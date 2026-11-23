# TravelPlan Context・Repository・Test Routingへの設計変遷

> PR #14 のマージコミット `4394987c27b6c6719ca4932c952063408f04f316` を Before、PR #15 の実装を After とする。検証対象のコミットと結果は §6 に記録する。

## 1. 何を改善するか

PR #14で、React非依存の`TravelPlanListUseCase`、Read Contract、`useQueryExecution`、開発用HTTP取得、Home / Plan List共通LoadingとUIのReactionを分離した。しかし、開発用データ・応答制御の都合がPageのURL処理とCompositionへ伝播し、`src/features/travel-plans/`の直下には異なる責務が同居している。

今回の目的は**Domain / Application / Infrastructure / Presentationの意味上のOwnershipを整理**し、**通常データ取得とテスト応答の選択を別のEntryで行う**こと。新しい汎用Frameworkや本番Backendの実装を目指さない。

### 実装の変遷

```mermaid
flowchart LR
  A["PR #8\nPlan List UI + 開発Preview HTTP"] --> B["PR #11\nHome表示 + Route Groups"]
  B --> C["PR #13\n取得OperationとRequest処理の分離"]
  C --> D["PR #14 / merged\nUseCase Class + QueryExecution\nDevelopment Composition / Loading"]
  D --> E["ContextによるOwnership\nHTTP Repository / Server Fixture\nproxy経由のTest Page"]
  classDef done fill:#e7f2ec,stroke:#4f7963,color:#183b28
  class A,B,C,D,E done
```

- **維持するもの:** HomeのJST選別・最大3件、Plan Listの更新時カード保持・失敗時の扱い、Retry/Refresh、Toast、Focus、Header操作、全幅Loading、SSR/Hydration、Abort、古いCompletionの無視、QueryExecutionのState semantics。
- **変えるもの:** Domainに属するファイルのOwnerとFilename、Repositoryの実装とComposition、開発用Fixtureの場所、`preview` / `scenario` / HTTP `attempt`というテスト制御の伝播。
- **変えないもの:** 本番Backend仕様を創作しない。現行の本番Home「利用不可」とPlan Listの404を守る。Root README、無関係な画面/コード、Client Query Libraryへの移行は対象外。

## 2. Before: #14 Merge時点

```mermaid
flowchart TD
  H["Home Page"] --> S1["?preview= を解析"]
  P["Plan List Page"] --> S2["?preview= を解析"]
  S1 --> HP["HomeJourneyPreview"]
  S2 --> PP["PlanListPreview"]
  HP --> C["useTravelPlanListPreviewUseCase(scenario)"]
  PP --> C
  C --> U["TravelPlanListUseCase"]
  C --> R["createPlanListPreviewRepository(scenario)\ncompletedAttempts Closure"]
  HP --> Q["useQueryExecution"]
  PP --> Q
  Q --> U
  U --> Port["TravelPlanRepository.list(signal?)"]
  Port -. "implemented by" .-> R
  R -->|"/api/dev/travel-plans\n?scenario=...&attempt=N"| API["Development Route Handler"]
  API --> F["UI Reference Fixture"]
  Q --> UI["HomeJourney / PlanList / Loading"]
```

**観察:** `PlanListPreviewScenario`の値がPage→Preview Component→Composition→Repository→APIへ伝播している。`attempt`はRetryのApplication契約ではなく、Serverが「最初の503、次は200」等を判定するテスト用リクエスト番号である。`completedAttempts`のClosure寿命、Scenario切替、Strict ModeとAbortが検証負担になった。Previewという語も「Homeの旅行プレビュー」と「テスト応答選択」を二重に意味していた。

## 3. After — 通常の取得と開発テストを分離する

```mermaid
flowchart TB
  subgraph Normal["通常の取得 (DevelopmentではFixture、Productionは未接続)"]
    NPage["/ または /travel-plans\nNormal Page"] --> NComp["Client Composition\nHTTP Repositoryを構成"]
    NComp --> U["TravelPlanListUseCase"]
    U --> RP["TravelPlanRepository Contract"]
    NComp --> HTTP["TravelPlanHttpRepository"]
    HTTP -. "同じ Port を実装" .-> RP
    HTTP -->|GET /api/travel-plans| Route["Next Route Handler"]
    Route -->|development| Fixture["src/server/fixtures\n通常のSample Data"]
    Route -. "production: 未契約 / 404" .-> Guard["Production Guard"]
  end
  subgraph Test["開発用Browser Test Harness"]
    URL["/?test=... または\n/travel-plans?test=..."] --> PX["src/proxy.ts\nDev限定のrewrite"]
    PX --> TP["/__test/home または\n/__test/travel-plans"]
    TP -->|"検証済みの Case 名"| TC["Client Test Composition\nFake を構成"]
    TC --> Fake["TravelPlanFakeRepository\nテスト専用の応答順序"]
    Fake -. "同じPort" .-> RP
  end
  NComp --> Q["同じuseQueryExecution"]
  TC --> Q
  Q --> U
  Q --> UI["同じHomeJourney / PlanList\nLoading / Toast / Focus"]
```

Client Composition の React Hook が `TravelPlanListUseCase` と各 Repository を生成し、画面の再レンダー間でインスタンスを保持する。内部 Test Page が Client Composition に渡すのは検証済みの Case 名だけ。`proxy.ts` は公開 URL の振り分けと内部 URL の直接アクセス拒否を担当する。

- **通常 Route** — 開発中の `TravelPlanHttpRepository` は引数のない `GET /api/travel-plans` を呼び、Route Handler が `src/server/fixtures/` の通常データを返す。
- **Test Route** — 開発時の公開 URL に `test` があれば内部 `/__test/...` へ Rewrite する。Test Page で Rewrite 元と Case を検証し、Home では `empty` と `initial-error`、Plan List では加えて `refresh-error` を受け入れる。空値、重複、未定義の値は 404。開発時も内部 URL の直接アクセスを拒否する。
- **本番 Guard** — Home は `?test` 付きでも「旅行プランは現在利用できません。」を表示する。Plan List、内部 Test Page、Fixture API は 404。開発時に限って Test Composition とサーバー Fixture を動的に読み込む。
- **画面遷移** — Header と履歴には公開 URL を使う。テスト画面の Case が変わると React の `key` が変わり、取得元と画面の状態を作り直す。旧リクエストは QueryExecution の cleanup で中断する。
- **応答順序** — Fake の各インスタンスが Case ごとの応答キューを持つ。中断された取得ではキューを進めず、最後の応答は以後も繰り返す。旧 API の Scenario と HTTP Attempt は廃止した。

## 4. ContextとRuntimeの別軸

```text
src/
  app/
    (pages)/page.tsx
    (pages)/travel-plans/page.tsx
    (test-pages)/%5F_test/home/page.tsx
    (test-pages)/%5F_test/travel-plans/page.tsx
    (endpoints)/api/travel-plans/route.ts
  proxy.ts
  contexts/
    TravelPlanner/
      kernel/
        TravelPlan/
          usecases/
            TravelPlanListUseCase.ts
            TravelPlanRepository.ts
            TravelPlanSummary.ts
          infrastructure/
            repositories/
              TravelPlanHttpRepository.ts
              testing/TravelPlanFakeRepository.ts
          presentation/
            HomeJourney.tsx
            PlanList.tsx
            PlanCard.tsx
            composition/
            ...local CSS / presentation helpers
  query/
    QueryExecution.ts
    QueryInvocationOptions.ts
    useQueryExecution.ts
  server/
    fixtures/travel-plans/...
  components/
    MichiHeader.tsx
```

- `contexts/TravelPlanner/kernel/TravelPlan`は**Domain MeaningのOwner**。この段階ではTravelPlanという一つのDomain単位だけを実装する。複数Domainの協調が必要になるまでCapabilityや空の階層を作らない。
- `TravelPlanRepository.list(signal?)` の戻り値である `TravelPlanSummary` は一覧取得専用の Read Model。UseCase・Read Port・Read Model を `usecases/` で所有する。HTTP と Fake はこの契約を実装し、Presentation は一覧用の型を参照する。独立した Domain の実装がないため、`domain/` ディレクトリの追加は見送った。 [PR #15 の配置判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7098256401)
- HTTP は `infrastructure/repositories/`、Fake は同ディレクトリの `testing/` に置く。Fake の成功応答は参照用 JSON の表示データを一覧用に投影する。Next.js が先頭をアンダースコアで始めるディレクトリを private folder として扱うため、ディレクトリ名 `%5F_test` で内部パス `/__test/` を定義する。
- `src/server/`は**Server Runtime専用のFixture / Response生成処理**。NextのConventionによるHTTP入口は引き続き`src/app/**/route.ts`。Domain RepositoryのConcrete Classを`src/server/repositories`へ一律移動しない。Browserに`src/server`をImportしない。
- `src/query`はContextの外側のUI-side取得mechanismとして維持。`framework/`への改称やExecutionの再設計は別検討。Server専用処理とClient境界を混ぜない。
- `presentation/`の中で必要なときにComponent / Modelを分類する。`features/`や最上位`presentation/`を重ねない。`plan-list.tsx`などは`PlanList.tsx`へ、Named ComponentのPrimary ExportとFilenameを一致させる。Frameworkの予約名`page.tsx`等は維持。
- `TravelPlanHttpRepository` は開発 API の応答を検証し、一覧用の項目へ投影する。非 2xx、JSON 解析エラー、不正な応答構造、中断を成功として返さない。サーバー Fixture は一覧の型を参照せず、開発 API のサンプル応答を所有する。

## 5. 代替案と採否の理由

| 案 | 判断 |
|---|---|
| `domain/repositories/` に一覧取得 Port を置く | 一覧専用の型を Domain に置くか UseCase 側へ逆依存するため、一覧取得を所有する `usecases/` にまとめた |
| Pageで`?preview=`を読み、各Componentに伝播 | 廃止。開発テスト用設定がPageとUIの責務に混ざる |
| 全PageをReact ContextでTest Scenario共有 | 不採用。今回欲しいのはPage単位のテスト入口で、Cross-page Global Stateではない |
| `proxy.ts`だけでAPI ResponseまでMockする | 不採用。ProxyはRoute選択に限定し、Fake Repositoryが応答を制御する |
| Proxy の書き換え先に `request.nextUrl.clone()` を使う | Next.js 16.4.6 はループバック IP を `localhost` に正規化する。検証で別オリジンへの Rewrite と判定され、内部 URL への直アクセス拒否により 404 になった。`skipProxyUrlNormalize` と `request.url` で Next.js が受け取ったオリジンを保つ |
| HTTPの`attempt`を維持 | 廃止。通常通信とテスト用の呼び出し番号を混同する |
| Fakeを`tests/`のみに置く | Node Testには適するがBrowserからURLで再現できない。Browser側Test Harness向けFakeはContextのtesting infrastructureに置き、Node Testでも再利用できるようにする |
| Server側に共有Mutable Scenario/Counterを置く | 不採用。別Request/ユーザーとの干渉と状態寿命の不明確化を避ける |
| Production Backend / HTTP DTOを今回確定 | 対象外。実Backend契約がない |
| Context内の全責務Directoryを最初に生成 | 不採用。使用する責務だけ実体化する |

## 6. 実装コミットと検証結果

| コミット | 実装範囲 |
|---|---|
| [`d434dfc`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/d434dfcd2a2e3568217941e80f9480d2f85d2953) | Context への責務移行、命名、依存関係 |
| [`0b138f5`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/0b138f5a3a18621ca94829ecffe9bc70c50d3a98) | HTTP Repository、通常画面の Composition、開発用 Fixture API |
| [`a6d719a`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a6d719a0a82cf9035a4fd1f077ea06efac2ebce4) | Proxy、内部 Test Page、Fake、ケース切り替えと依存境界のテスト |

- **Node とビルド** — `npm ci`、`npm run lint`、`npm run typecheck`、`npm test`（30 件）、`npm run build`、`git diff --check` が成功。Strict Mode の取得元の寿命、Abort と応答順序、失敗の理由、HTTP 応答検証、通常とテストの推移的依存を検証した。
- **開発用 Chrome 157** — 1440 / 390 / 320px で、通常画面の SSR と Hydration、JST の一覧選別と最大 3 件、5 つのテスト URL、再試行と復旧、連続失敗時の通知、短いビューポートと Reduced Motion の Overlay、通知表示中の更新操作、キーボードフォーカス、戻る操作、遷移時の HTTP 中断を確認した。公開 URL を保ち、ケース切り替えで以前の通知と状態を破棄した。
- **HTTP と本番成果物** — 開発 API は通常 200、旧制御クエリを送ると 400、旧 API と無効な Case・内部 Test Page の直接アクセスは 404。本番で Home の利用不可表示と Plan List・内部 Test Page・Fixture API の 404 を確認した。本番の JavaScript・HTML・RSC を検索し、Fake の実装、テスト Case またはサンプルを示す検索語は検出されなかった。
- **書式** — 対象差分を目視し、移動した JSX のテキストと CSS の差分を照合した。IntelliJ の自動整形は実行していない。

## 7. 関連資料

- [PR #14 / Merge Commit 4394987](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14)
- [前段のQueryExecution設計変遷](travel-plan-query-execution.md)
- [今回の実装Scope・受入契約](../plans/travel-plan-context-repository-test-routing.md)
- [Next.js 16 Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Next.js Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route)
- [Next.js Server / Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

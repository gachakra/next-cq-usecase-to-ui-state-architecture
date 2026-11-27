# TravelPlan Context・Repository・Test Routingへの設計変遷

> PR #14 のマージコミット `4394987c27b6c6719ca4932c952063408f04f316` から、PR #15 の取得経路の整理と PR #16 の UI 責務分離までを記録する。PR #15 時点の配置と検証は §3–6、PR #16 の配置と検証は §7 に記録する。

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
  E --> F["PR #15 追加変更\nDomain 契約 / Page 単位の Repository DI\nコンポーネントと CSS の近接配置"]
  F --> G["開発・本番で通常 Page と Fixture API を共通化"]
  G --> H["PR #16\nReact UI と CSS を src/ui へ移動"]
  class A,B,C,D,E,F,G,H done
```

- **維持するもの:** HomeのJST選別・最大3件、Plan Listの更新時カード保持・失敗時の扱い、Retry/Refresh、Toast、Focus、Header操作、全幅Loading、SSR/Hydration、Abort、古いCompletionの無視、QueryExecutionのState semantics。
- **変えるもの:** Domainに属するファイルのOwnerとFilename、Repositoryの実装とComposition、開発用Fixtureの場所、`preview` / `scenario` / HTTP `attempt`というテスト制御の伝播。
- **適用範囲** — 開発・本番の通常ページと API を共通化する。取得元は公開用サンプルを返すサーバー Fixture とし、実バックエンドの接続は別の変更として扱う。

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

## 3. After — Page が取得元を選択する

初回レビュー時点の `0831622` では、通常用とテスト用の各 Hook が Repository と UseCase を生成し、取得元ごとの UI Wrapper がそれらを呼んでいた。追加変更では Page が Provider を選び、共有 UI が同じ公開 Hook から Page 内の Repository を取得する。 [変更要求](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7100617176)、[確定した設計](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7100769033)

```mermaid
flowchart TB
  subgraph Normal["通常の取得（開発・本番共通）"]
    NPage["/ または /travel-plans"] --> NProvider["TravelPlanHttpApiProvider"]
    NProvider --> Http["TravelPlanHttpApi"]
    Http -->|GET /api/travel-plans| Route["Route Handler"]
    Route --> Fixture["src/server/fixtures\n公開用の共通サンプル"]
  end
  subgraph Test["開発用 Browser Test"]
    URL["公開 URL + ?test=..."] --> Proxy["src/proxy.ts"]
    Proxy -->|Rewrite| TP["内部 Test Page"]
    TP -->|"検証済みの Case 名"| TProvider["TravelPlanFakeDataSourceProvider"]
    TProvider --> Fake["TravelPlanFakeDataSource"]
  end
  NProvider -->|登録| Context["Page 内の Repository Context"]
  TProvider -->|登録| Context
  UI["共有 HomeJourney / PlanList"] --> Hook["公開 useTravelPlanListUseCase()"]
  Hook -->|取得| Context
  Hook -->|生成| Operation["非公開 TravelPlanListUseCase"]
  UI --> Q["useQueryExecution"]
  Q -->|実行| Operation
  Operation --> Port["Domain の TravelPlanRepository"]
  Http -. 実装 .-> Port
  Fake -. 実装 .-> Port
```

Page は Client Provider に描画する子要素を渡す。内部 Test Page が提供するデータ引数は Case 名で、Provider がクライアント側の境界内で具象クラスを生成する。取得元は Provider のマウント単位で固定し、切り替え時は配下ごと再マウントする。公開 Hook が Context を読み、同じ `useTravelPlanListUseCase.ts` 内の非公開 Class を構成する。Class の Operation は、注入された Repository で一覧を取得し、取得前後の中断を処理する。ファイルの React 依存は Hook に集中する。 [Next.js の Context Provider](https://nextjs.org/docs/app/getting-started/server-and-client-components#context-providers)

Page 単位 DI の導入時点では、本番 Home の利用不可表示と、一覧 Page・通常 API の 404 が残っていた。追加決定により、通常 Page と公開用 Fixture の取得を開発・本番の共通経路に統一した。 [通常経路の確定](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7127174706)

- **通常 Route** — 開発・本番ともに同じ Home / Plan List、Provider、UseCase、`TravelPlanHttpApi` を使う。`GET /api/travel-plans` は公開用サンプル5件を `200` と `Cache-Control: no-store` で返す。既存の中断可能な 900ms の待機は、両環境で初回読込と更新を確認できるように維持する。
- **Test Route** — 開発時の公開 URL に `test` があれば内部 `/__test/...` へ Rewrite する。Test Page で Rewrite 元と Case を検証し、Home では `empty` と `initial-error`、Plan List では加えて `refresh-error` を受け入れる。空値、重複、未定義の値は 404。開発時も内部 URL の直接アクセスを拒否する。
- **本番のテスト経路** — 公開 URL の `?test=` は通常ページを表示し、内部 Test Page の直接アクセスは 404。Fake の Provider は開発時の内部 Test Page でのみ読み込む。
- **画面遷移** — Header と履歴には公開 URL を使う。テスト画面の Case が変わると Provider の `key` が変わり、取得元、UseCase、画面状態を作り直す。旧リクエストは QueryExecution の cleanup で中断する。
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
          domain/
            TravelPlanSummary.ts
            repositories/TravelPlanRepository.ts
          usecases/
            useTravelPlanListUseCase.ts
          infrastructure/repositories/
            TravelPlanHttpApi.ts
            testing/TravelPlanFakeDataSource.ts
          providers/
            TravelPlanRepositoryProvider.tsx
            TravelPlanHttpApiProvider.tsx
            testing/TravelPlanFakeDataSourceProvider.tsx
          presentation/
            HomeJourneyShell.tsx
            components/
              HomeJourney/{HomeJourney.tsx,HomeJourney.module.css,selectHomeJourneyPlans.ts}
              PlanList/{PlanList.tsx,PlanList.module.css}
              PlanCard/{PlanCard.tsx,PlanCard.module.css,planCover.ts}
              TravelPlanLoadingRegion/{TravelPlanLoadingRegion.tsx,TravelPlanLoadingRegion.module.css}
              TravelPlanLoadingIndicator/{TravelPlanLoadingIndicator.tsx,TravelPlanLoadingIndicator.module.css}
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
- 現在の Provider は TravelPlan の取得元を一つ登録する。複数の Repository が必要になった時点で、Context 単位の型付き集合を含めて構成を比較する。 [Provider の追加判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7127083727)
- `domain/` が `TravelPlanSummary` と `TravelPlanRepository.list(signal?)` の契約を所有する。具象データソース、UseCase、Presentation はこの一覧用 Read Model を参照する。Domain の依存は Domain 内で閉じ、HTTP 応答の検証と投影はデータソースが担う。
- HTTP は `infrastructure/repositories/`、Fake は同ディレクトリの `testing/` に置く。Fake の成功応答は参照用 JSON の表示データを一覧用に投影する。Next.js が先頭をアンダースコアで始めるディレクトリを private folder として扱うため、ディレクトリ名 `%5F_test` で内部パス `/__test/` を定義する。
- `src/server/`は**Server Runtime専用のFixture / Response生成処理**。NextのConventionによるHTTP入口は引き続き`src/app/**/route.ts`。Domain RepositoryのConcrete Classを`src/server/repositories`へ一律移動しない。Browserに`src/server`をImportしない。
- `src/query`はContextの外側のUI-side取得mechanismとして維持。`framework/`への改称やExecutionの再設計は別検討。Server専用処理とClient境界を混ぜない。
- 専用 CSS は各コンポーネントと同居する。`planCover` は PlanCard、`selectHomeJourneyPlans` は HomeJourney と同じディレクトリに置く。UI の `src/ui/components/TravelPlan/` への移動は PR #16 の担当とする。 [UI のスコープ訂正](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7127465154)
- `TravelPlanHttpApi` は通常 API の応答を検証し、一覧用の項目へ投影する。HTTP エラーや応答の解析・構造の不正では取得を失敗させ、AbortSignal で中断を伝える。サーバー Fixture は API のサンプル応答を所有する。将来の実バックエンドへの切り替えは通常 API のサーバー側で行う。

## 5. 代替案と採否の理由

| 案 | 判断 |
|---|---|
| 一覧契約を `usecases/` に置く | 初回レビュー時点の構成。Domain に一覧用 Read Model と契約をまとめる追加判断を採用し、依存を Domain 内で完結させた |
| 取得元ごとに UI Wrapper と生成 Hook を用意する | 初回レビュー時点の構成。Page による Provider の選択へ集約し、通常用とテスト用が同じ UI と公開 Hook を呼ぶ |
| CSS を `presentation/styles/` に集約する | 編集時にコンポーネントと専用スタイルを対応付けやすいため、各 `components/<ComponentName>/` に同居させた |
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

### 初回レビューまで

| コミット | 実装範囲 |
|---|---|
| [`d434dfc`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/d434dfcd2a2e3568217941e80f9480d2f85d2953) | Context への責務移行、命名、依存関係 |
| [`0b138f5`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/0b138f5a3a18621ca94829ecffe9bc70c50d3a98) | HTTP Repository、通常画面の Composition、開発用 Fixture API |
| [`a6d719a`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a6d719a0a82cf9035a4fd1f077ea06efac2ebce4) | Proxy、内部 Test Page、Fake、ケース切り替えと依存境界のテスト |

- **Node とビルド** — `npm ci`、`npm run lint`、`npm run typecheck`、`npm test`（30 件）、`npm run build`、`git diff --check` が成功。Strict Mode の取得元の寿命、Abort と応答順序、失敗の理由、HTTP 応答検証、通常とテストの推移的依存を検証した。
- **開発用 Chrome 157** — 1440 / 390 / 320px で、通常画面の SSR と Hydration、JST の一覧選別と最大 3 件、5 つのテスト URL、再試行と復旧、連続失敗時の通知、短いビューポートと Reduced Motion の Overlay、通知表示中の更新操作、キーボードフォーカス、戻る操作、遷移時の HTTP 中断を確認した。公開 URL を保ち、ケース切り替えで以前の通知と状態を破棄した。
- **HTTP と本番成果物** — 開発 API は通常 200、旧制御クエリを送ると 400、旧 API と無効な Case・内部 Test Page の直接アクセスは 404。本番で Home の利用不可表示と Plan List・内部 Test Page・Fixture API の 404 を確認した。本番の JavaScript・HTML・RSC を検索し、Fake の実装、テスト Case またはサンプルを示す検索語は検出されなかった。
- **書式** — 対象差分を目視し、移動した JSX のテキストと CSS の差分を照合した。IntelliJ の自動整形は実行していない。

### Page 単位 DI と Component/CSS の近接配置

| コミット | 実装範囲 |
|---|---|
| [`a0954a6`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a0954a694db150dd4ff39348568ded000ae29473) | Domain の契約とモデル、具象データソースの命名、コンポーネントと CSS の配置 |
| [`ec37910`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/ec37910147c736f3ce73b98b572dc1d102acc4d8) | Page 単位の Provider、公開 Hook と非公開 UseCase、関連する依存境界と寿命のテスト |

- **Node とビルド** — `npm ci`、lint、型検査、Node テスト 31 件、本番ビルド、差分チェックが成功。実際の Provider 経由で注入・取得結果・例外・中断を検証し、Strict Mode と同一画面の再レンダー、Case 変更時の既存リクエストの中断と新しい状態を確認した。
- **Chrome 157** — 開発の 5 テスト URL、SSR / Hydration、RSC の Case 変更、戻る操作、再試行、通知、Focus、320px での更新、Reduced Motion、遷移時の HTTP 中断を再確認した。本番の Home 利用不可表示、一覧・内部 Test Page・Fixture API の 404 も確認した。
- **表示差分と成果物** — 専用 CSS 5 ファイルは移動前後で同一。1440 / 390 / 320px の Home・一覧・Home の空状態・一覧の初回エラー状態を、Next.js の開発用インジケーターを隠した同条件で撮影し、12 枚すべてが変更前と一致した。本番の JavaScript・HTML・RSC に、検索対象の Fake の実装名、Case、サンプル ID は検出されなかった。
- **書式** — 対象差分を目視し、IntelliJ の自動整形は実行していない。

### 開発・本番の通常経路共通化

| コミット | 実装範囲 |
|---|---|
| [`a27d79e`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a27d79e524d919d19dca3cf014de901e8f6093b6) | 通常 Page と Fixture API の共通化、旧 Unavailable 表示の削除、API・Proxy の回帰テスト |

- **静的検証** — `npm ci`、lint、型検査、Node テスト33件、本番ビルド、差分チェックが成功。通常 API を両環境で呼び出す回帰テストと、本番の公開 URL が Rewrite されない検証を追加した。
- **実 HTTP** — 両環境の `GET /api/travel-plans` は 200、応答本文はバイト単位で一致した。旧制御クエリは 400、旧 API と内部 Test Page は 404。開発では空・不明・重複 Case も 404。
- **Chrome 158** — 開発の5ケース、両環境の通常表示と Hydration、一覧更新と遷移時の HTTP 中断を確認。本番の公開 URL に `?test=` を付けると通常表示になった。本番で一時的な 503 をブラウザ側から注入し、両画面のエラー通知、再試行、Focus 復帰も確認した。
- **表示と成果物** — 1440 / 390 / 320px の Home と一覧の画像は、両環境間と変更前後の開発環境で各6枚が一致した。比較時は Next.js の開発用インジケーターを隠した。本番の JavaScript・HTML・RSC で調べた Fake の識別文字列は検出されず、通常 Fixture のサンプル ID はサーバーバンドルにのみ存在した。
- **書式** — 対象差分を手動で確認した。IntelliJ CLI の自動整形は未実施。

## 7. PR #16 — React UI の責務を分離

PR #15 は、コンポーネントと専用 CSS Module を Context 内で同居させた。PR #16 では、一つの画面から複数の Context を利用できる構成に向け、同居を保ったまま React UI の配置を `src/ui/components/TravelPlan/` へ移した。PR #15 を含む `main` は二親のマージコミット `5e580fd` で PR #16 の作業ブランチに取り込んだ。 [PR #16 の実装指示](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/16#issuecomment-7216735611)

```mermaid
flowchart LR
  App["app の通常 Page / Test Page"] --> UI["src/ui/components/TravelPlan\nTSX と専用 CSS Module"]
  App --> Provider["TravelPlan Context の Provider"]
  UI --> UC["TravelPlan Context の UseCase Hook"]
  UI --> Model["TravelPlan Context の Domain 型"]
  UI --> Query["src/query"]
```

| 移動した責務 | 移動先 |
|---|---|
| HomeJourney と専用 CSS、HomeJourneyShell、JST 選別 | `src/ui/components/TravelPlan/HomeJourney/` |
| PlanList と専用 CSS | `src/ui/components/TravelPlan/PlanList/` |
| PlanCard と専用 CSS、表紙画像の選択 | `src/ui/components/TravelPlan/PlanCard/` |
| Loading の領域とインジケーター、各専用 CSS | `src/ui/components/TravelPlan/TravelPlanLoadingRegion/` と `TravelPlanLoadingIndicator/` |

JST 選別と表紙画像の選択は、それぞれを使うコンポーネントのそばに置いた。共通の `MichiHeader` とシェル CSS は Home と一覧の両方から利用する。通常 Page と Test Page は移動した同じ UI を読み込み、TravelPlan Context から UI への依存は Import Graph テストで検査する。 [実装計画と受入条件](../plans/travel-plan-ui-ownership-separation.md)

### 実装と検証

- 二親のマージコミット [`5e580fd`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/5e580fd49fc217a20056ce712a99b0da81264067) と UI 移動のコミット [`3be645e`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/3be645e2cf9bf5c64cbd3aee0cf27233d0bd6db5)。
- **差分** — TSX 6ファイルと表示ヘルパー2ファイルは import を除いて同一。CSS Module 5ファイルはバイト単位で一致した。通常 Page と Test Page の4ファイルは UI の import だけを変更した。
- **Node とビルド** — `npm ci`、lint、型検査、Node テスト34件、本番ビルド、差分チェックが成功。Import Graph で通常とテストの両経路が同じ移動先の UI を使うこと、TravelPlan Context が UI に依存しないことを確認した。
- **HTTP** — 開発と本番で通常 API は 200 と同じ公開用サンプルを返した。応答本文は両環境と PR #15 の検証結果で一致。旧 API と内部テスト URL は404、本番の公開 URL の `?test=` は通常取得になった。本番成果物で検索した Fake の識別文字列は検出されず、通常 Fixture のサンプル ID はサーバーバンドルで確認した。
- **Chrome 158** — 1440 / 390 / 320px の Home、一覧、Home の空状態、一覧の初回エラー状態を同条件で撮影し、移動前後で12枚すべて一致した。開発と本番の通常画面6枚も一致した。SSR / Hydration、開発の5ケース、再試行、Toast、キーボードの Focus、Reduced Motion、Loading Overlay、画面遷移による中断を検証した。
- **書式** — 移動前後の対象差分と JSX・CSS の同一性を確認した。IntelliJ CLI の自動整形は未実施。

## 8. 関連資料

- [PR #14 / Merge Commit 4394987](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14)
- [前段のQueryExecution設計変遷](travel-plan-query-execution.md)
- [今回の実装Scope・受入契約](../plans/travel-plan-context-repository-test-routing.md)
- [Next.js 16 Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Next.js Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route)
- [Next.js Server / Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

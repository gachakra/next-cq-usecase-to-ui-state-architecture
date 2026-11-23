# TravelPlan Context・Repository・Test Routingへの設計変遷

> **Status: Proposed target / not implemented.** 2026-11-23、PR #14のMerge Commit `4394987c27b6c6719ca4932c952063408f04f316`をBeforeとする。ここにあるAfter図とDirectoryは**今後の実装契約**であり、現時点の実コードを記述していない。採用理由はこのNext Repositoryの既存コードとテストに基づく。

## 1. 何を改善するか

PR #14で、React非依存の`TravelPlanListUseCase`、Read Contract、`useQueryExecution`、開発用HTTP取得、Home / Plan List共通LoadingとUIのReactionを分離した。しかし、開発用データ・応答制御の都合がPageのURL処理とCompositionへ伝播し、`src/features/travel-plans/`の直下には異なる責務が同居している。

今回の目的は**Domain / Application / Infrastructure / Presentationの意味上のOwnershipを整理**し、**通常データ取得とテスト応答の選択を別のEntryで行う**こと。新しい汎用Frameworkや本番Backendの実装を目指さない。

### 実装の変遷（実績と提案の区別）

```mermaid
flowchart LR
  A["PR #8\nPlan List UI + 開発Preview HTTP"] --> B["PR #11\nHome表示 + Route Groups"]
  B --> C["PR #13\n取得OperationとRequest処理の分離"]
  C --> D["PR #14 / merged\nUseCase Class + QueryExecution\nDevelopment Composition / Loading"]
  D -. "今回: 未実装" .-> E["ContextによるOwnership\nHTTP Repository / Server Fixture\nproxy経由のTest Page"]
  classDef done fill:#e7f2ec,stroke:#4f7963,color:#183b28
  classDef proposed fill:#fff6de,stroke:#b28d45,color:#523b14
  class A,B,C,D done
  class E proposed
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

## 3. After: 通常の取得と開発テストを分離する

```mermaid
flowchart TB
  subgraph Normal["通常の取得 (DevelopmentではFixture、Productionは未接続)"]
    NPage["/ または /travel-plans\nNormal Page"] --> NComp["Client Composition\nHTTP Repositoryを構成"]
    NComp --> U["TravelPlanListUseCase"]
    U --> RP["TravelPlanRepository Contract"]
    RP -. implementation .-> HTTP["TravelPlanHttpRepository"]
    HTTP -->|GET /api/travel-plans| Route["Next Route Handler"]
    Route -->|development| Fixture["src/server/fixtures\n通常のSample Data"]
    Route -. "production: 未契約 / 404" .-> Guard["Production Guard"]
  end
  subgraph Test["開発用Browser Test Harness"]
    URL["/?test=... または\n/travel-plans?test=..."] --> PX["src/proxy.ts\nDev限定のrewrite"]
    PX --> TP["/__test/home または\n/__test/travel-plans"]
    TP --> TC["Client Test Composition\nCaseを検証してFakeを構成"]
    TC --> Fake["TravelPlanFakeRepository\nテスト専用の応答順序"]
    Fake -. "同じPort" .-> RP
  end
  NComp --> Q["同じuseQueryExecution"]
  TC --> Q
  Q --> U
  Q --> UI["同じHomeJourney / PlanList\nLoading / Toast / Focus"]
```

上図は**責務とデータの論理経路**を表す。具体的なCall Siteでは、React Hook内で`TravelPlanListUseCase`と選択したRepositoryを構成する。Server ComponentからClient ComponentへRepository Class Instanceを直渡ししない。FakeはBrowserのTest CompositionがClient側で生成する。`proxy.ts`はRewriteを判定する入口だけであり、Repository、Fake、Responseの生成を担当しない。

- **通常Route:** `?test=`を知らない。`TravelPlanHttpRepository`はScenario/AttemptなしでHTTPを呼ぶ。開発中の`GET /api/travel-plans`は`src/server/fixtures/`の通常データを返す。現在Backend未接続の本番は404 / unavailableを保持し、架空のEndpointやDTOを完成したものと扱わない。
- **Test Route:** 開発中の`?test=empty`、`?test=initial-error`、`?test=refresh-error`を入口で明示的な内部`/__test/...`にRewriteする。対象はHomeとPlan List。`?test=normal`は不要で、パラメータなしが通常表示。Test Page側で許可済みCase IDを検証し、正常・空・失敗→回復などをFakeとして再現する。各画面に増えるCaseは機能ごとの分類を持ち、全App共通の巨大Enumにしない。
- **本番Guard:** `?test=`を通常の挙動へ混入させず、Test Pageの直接アクセスも拒否する。`proxy`での除外だけに依存せず、Test Page/Route Handler自身もProduction Guardを持つ。Buildへのファイル混入とRuntimeで利用可能であることは別なので、実際のProduction Build・HTTPを検査する。
- **通常Navigation:** Test URLでの`currentHref`やHome→Listの遷移は公開URLを参照し、`/__test/`等の内部パスを漏らさない。URL重複パラメータ・不正Caseを404等で明示的に拒否する。RewritesとRSC Client Navigation/History/Refresh/SSR/Hydrationを実Browserで確かめる。
- **Attempt廃止:** 通常APIの`scenario` / `attempt`、本番向けRepositoryの`completedAttempts`は削除。Test Fake内部で応答順序を管理する小さなCall Counterは許容するが、UseCase・Repository Contract・通常HTTP・URLの引数にはしない。Abort時のカウントとStrict Mode再実行の扱いはFakeの検証契約で決める。

## 4. ContextとRuntimeの別軸

```text
src/
  app/
    (pages)/page.tsx
    (pages)/travel-plans/page.tsx
    (test-pages)/__test/home/page.tsx
    (test-pages)/__test/travel-plans/page.tsx
    (endpoints)/api/travel-plans/route.ts
  proxy.ts
  contexts/
    TravelPlanner/
      kernel/
        TravelPlan/
          domain/
            repositories/TravelPlanRepository.ts
          usecases/
            TravelPlanListUseCase.ts
          infrastructure/
            repositories/
              TravelPlanHttpRepository.ts
              testing/TravelPlanFakeRepository.ts
          presentation/
            HomeJourney.tsx
            PlanList.tsx
            PlanCard.tsx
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
- `domain/repositories/`はRead Contract候補の置き場、`infrastructure/repositories/`はConcrete implementationの置き場。Fakeも**TravelPlanのRepository実装**なので`infrastructure/repositories/testing/`に配置する。`test-support/`のようなDomain Owner不明の最上位Directoryは使わない。
- **重要なモデル境界:** 現行`TravelPlanRepository.list()`が返す`TravelPlanSummary`は暫定の一覧Read Modelで、Domain Entityでも本番HTTP DTOでもない。Contractを`domain/repositories/`へ置く場合、`domain/`が`usecases/`や`presentation/`を逆Importしないよう意味と型のOwnerをレビューする。Application固有のRead Portと判断した場合は`usecases/`側へ置く代案を具体的に示してから決める。現存しないDomain Entity/Backend契約を強引に作らない。
- `src/server/`は**Server Runtime専用のFixture / Response生成処理**。NextのConventionによるHTTP入口は引き続き`src/app/**/route.ts`。Domain RepositoryのConcrete Classを`src/server/repositories`へ一律移動しない。Browserに`src/server`をImportしない。
- `src/query`はContextの外側のUI-side取得mechanismとして維持。`framework/`への改称やExecutionの再設計は別検討。Server専用処理とClient境界を混ぜない。
- `presentation/`の中で必要なときにComponent / Modelを分類する。`features/`や最上位`presentation/`を重ねない。`plan-list.tsx`などは`PlanList.tsx`へ、Named ComponentのPrimary ExportとFilenameを一致させる。Frameworkの予約名`page.tsx`等は維持。
- `TravelPlanHttpRepository`はClassとしHTTP通信を閉じる。Preview Fixture JSONをProduction DTOの確定契約にしない。Responseは既存の開発用Contractに対して最低限のRuntime検証を行うか、未実施を明示する。汎用Http Client、DI Container、Cache Libraryを今回追加しない。

## 5. 代替案と採否の理由

| 案 | 判断 |
|---|---|
| Pageで`?preview=`を読み、各Componentに伝播 | 廃止。開発テスト用設定がPageとUIの責務に混ざる |
| 全PageをReact ContextでTest Scenario共有 | 不採用。今回欲しいのはPage単位のテスト入口で、Cross-page Global Stateではない |
| `proxy.ts`だけでAPI ResponseまでMockする | 不採用。ProxyはRoute選択に限定し、Fake Repositoryが応答を制御する |
| HTTPの`attempt`を維持 | 廃止。通常通信とテスト用の呼び出し番号を混同する |
| Fakeを`tests/`のみに置く | Node Testには適するがBrowserからURLで再現できない。Browser側Test Harness向けFakeはContextのtesting infrastructureに置き、Node Testでも再利用できるようにする |
| Server側に共有Mutable Scenario/Counterを置く | 不採用。別Request/ユーザーとの干渉と状態寿命の不明確化を避ける |
| Production Backend / HTTP DTOを今回確定 | 対象外。実Backend契約がない |
| Context内の全責務Directoryを最初に生成 | 不採用。使用する責務だけ実体化する |

## 6. 実装上のリスクと記録すべき検証

1. **Server/Client serializability:** Fake RepositoryやUseCase ClassをServer→Client Propsで渡さず、Client Composition内で安定化。Strict Modeによる再実行と取得元のInstance Lifetime、NavigationでのScope切替を確認する。
2. **Proxy Rewrite:** `src/proxy.ts`のMatcher、`?test=`の検証、内部Test Path、直接アクセス、本番Guard、RSC Client Navigation、URL/History、Header Linkと`currentHref`を確認。書き換えによるUI状態の二重化や無限Rewriteを防ぐ。
3. **UI parity:** Home/Plan ListのNormal/Empty/Initial Error/Refresh Error、Loading、Toast/Focus、320px操作、Reduced Motion、日付境界、SSR/Hydrationを前後で比較する。
4. **HTTP Test:** 開発通常Endpointの成功と不正Request、本番404、失敗・Abort・不正JSONのHttpRepositoryでの処理をFake Fetch等で検証。Fake利用のComponent TestだけでHTTP境界の検証完了とはしない。
5. **Dependency Graph:** 通常ClientのImportから`testing/`、`src/server/`、Test Routeに到達できないこと、Test Routeが通常UI/UseCase/QueryExecutionを再利用することをテストする。
6. **Specification:** `docs/plans/`の旧記述は当時の比較・実績であるため削除せず、新しい採用Decisionと現在の実装との違いを明記する。実装完了時にこの文書のAfterを検証結果とCommitへ紐付け、提案状態を更新する。

## 7. 関連資料

- [PR #14 / Merge Commit 4394987](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14)
- [前段のQueryExecution設計変遷](travel-plan-query-execution.md)
- [今回の実装Scope・受入契約](../plans/travel-plan-context-repository-test-routing.md)
- [Next.js 16 Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Next.js Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route)
- [Next.js Server / Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

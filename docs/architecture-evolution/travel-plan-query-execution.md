# Travel Plan Query Execution — 設計変遷と次段階の判断

> **Status: Next refactoring proposal / 未実装（2026-11-22）**
>
> この文書は、Next.js / Reactアプリケーションにおける実際の実装・レビューを出発点とした**設計変遷の記録**である。正式な全機能共通Architecture Specificationではない。「実装済み」と「次に採用する方針／検証事項」を区別する。新しいPRでの実装・検証後に実際のファイル構成・依存関係・残課題を更新する。

## 1. これまでに起きたこと

| 段階 | 実装・観測したこと | 状態・根拠 |
| --- | --- | --- |
| [PR #11](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/11) | Home「旅のつづき」とPlan Listに、それぞれ取得・中断・State更新を伴うClient-side UIが存在。取得元は共有していても非同期Request管理が重複していた | 既存実装。Merge Commit [`e6ff6a7`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e6ff6a7280a97c0226a1e0a407fe6c6865ec87de) |
| [PR #13](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13) | React非依存の `travelPlanListRead` と、`createTravelPlanListRequest` / `useTravelPlanListRequest` に取得の管理を分離。HomeとListの二重Stateを解消 | **実装・レビュー済み／Merge済み**。HEAD `9723925`、Merge Commit [`e4dbc9d`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e4dbc9dab1a082053cc902bf5b74730c3f72740d) |
| 本PR | 「一覧取得」というUseCaseをClassと依存構成で明示し、非同期取得Stateと遷移の所有者を `QueryExecution` にまとめる。同時にHomeとListのLoading UXの不整合を解消 | **次の実装／未完了** |

PR #13の方式は、二画面に分散した非同期処理を小さく整理する有効な第一段階だった。今回の変更理由は、その成果を否定することではなく、次の残課題が具体的になったためである。

1. `Reader` / `Loader` / `Request` が隣接し、名前だけではApplication Operation・依存構成・Execution Stateの所有者を追いにくい。
2. `initialSnapshot`、`startTravelPlanListRefresh`、`createTravelPlanListRequest`、React Hook間に状態遷移の処理が分散し、状態の意味を把握する際に複数ファイルを行き来する。
3. 非同期Application Operationの結果を複数UIで扱うと、初回Loading・再取得・Failure・Abort・再試行・UI Reactionを統一した語彙で表す価値がある。
4. Homeの局所LoadingとPlan Listの全画面Modal Overlayは、同じ一覧取得でUXが異なり、Header操作やAccessibilityの設計も一致していない。

## 2. Before: PR #13で確定した実装

以下はPR #13 HEAD `9723925`での**実装済み構成**。参照: [当時の設計比較図](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7064167781)。

```mermaid
flowchart TB
  subgraph UI[UI]
    Home[HomeJourney]
    Preview[PlanListPreview]
    List[PlanList]
  end
  subgraph Composition[Preview / Application composition]
    Loader[usePlanPreviewLoader]
    Read[travelPlanListRead]
    Reader[createPlanListPreviewReader]
  end
  subgraph Execution[Request / React state]
    Hook[useTravelPlanListRequest]
    Request[createTravelPlanListRequest]
  end
  Endpoint[Development HTTP endpoint]
  Home --> Loader
  Home --> Hook
  Preview --> Loader
  Preview -->|passes readPlans| List
  List --> Hook
  Loader -->|composes| Read
  Loader -->|constructs| Reader
  Hook -->|creates| Request
  Request -.->|invokes supplied function| Read
  Read -.->|invokes injected reader| Reader
  Reader --> Endpoint
```

- Requestの重複開始・Abort・後着Completion抑止は `createTravelPlanListRequest` が担当し、ReactへのState反映は `useTravelPlanListRequest` が担当する。
- PR #13の専用Stateは `unavailable / loading / refreshing / loaded / failed`。 `unavailable`は主にHomeのPreview取得元が利用できない場合を表す。
- HomeのRetry、JST基準での選別・最大3件、Plan ListのRefreshとOverlay、両画面のToast・Focusは画面の責務。
- Preview取得側はHTTPとScenario、`completedAttempts`を管理。HTTP成功とHTTP Errorは計数するが、AbortやNetwork Failureでは計数しない。

## 3. After候補: 明示的UseCaseと汎用QueryExecution

**以下は次の実装方針を表す候補図で、現時点の実装済みコードではない。** 実装後は実際の依存方向・ファイル名で書き換える。

```mermaid
flowchart TB
  subgraph UI[UI / Presentation]
    Home2[HomeJourney]
    Preview2[PlanListPreview]
    List2[PlanList]
    SharedLoading[Shared Loading UI]
  end
  subgraph Composition[Application operation composition]
    DI[useTravelPlanListUseCase]
    Class[TravelPlanListUseCase - private class]
    DataSource[Preview data access - naming TBD]
  end
  subgraph Execution[React Query Execution]
    Hook2[useQueryExecution]
    Contract[QueryExecution of Data]
  end
  Endpoint2[Development HTTP endpoint]
  Home2 --> DI
  Preview2 --> DI
  Preview2 -->|passes UseCase| List2
  Home2 --> Hook2
  List2 --> Hook2
  DI -->|constructs and injects dependency| Class
  DI --> DataSource
  Hook2 -->|exposes state and operations| Contract
  Home2 -->|renders by isPending| SharedLoading
  List2 -->|renders by isPending| SharedLoading
  Hook2 -.->|execute with optional signal| Class
  Class -.->|reads from| DataSource
  DataSource --> Endpoint2
```

この図の `SharedLoading` は**UI表示の再利用**であり、同一のQueryExecution instanceを両画面が共有することやGlobal Cacheを意味しない。 `useQueryExecution` はReact Hooksを利用する境界で、UseCase ClassとData AccessはReact非依存の操作として扱う。

### Application Operation

- `useTravelPlanListUseCase.ts`にModule top-levelの非公開 `TravelPlanListUseCase` Classと、依存を構成する公開 `useTravelPlanListUseCase()` を置く。ClassをHookの内側に定義しない。
- 今回は固有Query Inputを持たないので `execute(options?: QueryInvocationOptions)` を最小の契約とする。`QueryInvocationOptions` は `{ readonly signal?: AbortSignal }`。
- `AbortSignal`はInvocation固有の任意情報。UIからUseCase、Preview Data Access、`fetch`へ伝達する。Signalが実際のRequest中断やServer処理取消を必ず保証するわけではない。
- Scenario／AttemptはPreview Data Accessが管理し、Application Operationや汎用Executionへ漏らさない。Hookの依存IdentityとScenario切替で不必要に再取得・Attempt初期化しないことを確認する。

### QueryExecution

- `QueryExecution<Data>`の公開する**基本State**: `data`、`error`、`isPending`、`isSuccess`、`isError`。基本操作: `refresh(): boolean`（進行中の重複取得を開始しない）。 `status` / `execute` / `clear` / 公開`abort`は今回は増やさない。
- 状態更新・遷移の**所有者は`useQueryExecution()`**とする。内部は単一Lifecycle状態から3つの判定Flagを導出する。取得Stateを画面側にコピーしない。
- 初回はPending。再取得を開始しても以前のData/Errorを消さない。成功時はDataを更新しErrorを消す。失敗時はDataを`undefined`、Errorを今回のFailureに更新する。Pending中はSuccess/ErrorのFlagをfalseとする。
- 初回とRefreshを**別の公開Statusに分けない**。必要なLoading表現はPendingと利用可能Data等からUIが決定する。`unavailable`はPreview利用可否のUI判断であり、汎用ExecutionのStateに入れない。
- HomeのJST選別には**成功した取得結果に対応する完了時刻**が必要。必要ならread-onlyな`completedAt` metadataを最小限公開し、Dataとの整合を確認する。
- 1つの失敗状態Flagでは同じErrorでの連続したFailureを個別通知できないことがある。**各完了に応じたUI Reactionを失わない最小手段**を具体的に検証する。公開Contractの追加が必要なら、Call Siteと代替案を示す。
- Abort・古いCompletion・Unmount・Strict Mode・同期例外・依存変更を、現行PR #13で検証した契約と照合する。独自Cache、汎用Query Engine、未要求のRepositoryを先行追加しない。

## 4. 同じPRの別段階: Loading UXの統一

このUI変更はExecutionの責務ではない。共有Queryの `isPending` をUIで消費し、画面の表示・操作だけを統一する。

| 観点 | PR #13現在 | 次のUX要件 |
| --- | --- | --- |
| Home | 対象セクション内のLoading文言、Overlayなし | Plan Listと共通のSpinner / Overlay / 文言 |
| Plan List | 全画面Overlay、`aria-modal`、Headerも`inert`対象 | 対象コンテンツを操作不可にし、Header Navigationは原則維持 |
| 共通Header | 各画面の描画責務を含む | 共有Layoutへの配置を候補として評価（先に決め打ちしない） |

- Headerを利用可能にするなら、現行の画面全体の`inert`と`role="dialog" aria-modal="true"`をそのまま複製しない。Keyboard、Focus、Scroll、`aria-busy`、`role="status"`を再評価する。
- Home固有のRetry / Empty / Error、Plan Listの既存Card保持・失敗時消去、Preview Guard、Toast、Focus、Navigationは維持する。
- 旧UI Referenceの「Homeに全画面Overlayを表示しない」という記述と、新要件を混同しない。確定したUXに従って参照文書を更新する。
- 実装・Reviewでは**Application / Executionの整理**と**Loading / HeaderのUI変更**を意味のある別Commitにする。

## 5. 検証、未決事項、記録の更新

**既定の受入条件**: UseCaseのReact非依存Test、State Transition、重複Refresh、Failure連続通知、Abort後の旧Success / Failureの抑止、Strict ModeのEffect lifecycle、Preview Attempt計数、HomeのJST選別・Focus、Plan ListのData保持・Overlay・Focus、本番Preview Guard、Lint / Typecheck / Tests / Build、必要なBrowser/Accessibility回帰。

**実装時に具体化する点**: CompletionをUIへ通知する最小機構、成功時刻とDataの整合、UseCase／Preview取得元のinstance identityと寿命、共有Headerの配置。これらは無条件に汎用Frameworkを拡張する理由とはしない。

**設計履歴の更新方法**: このDocumentに実際の決定とテスト済み結果を追加し、After候補図を実装した依存図へ差し替える。履歴としてのBeforeは保持する。議論全文を貼らず、採用理由・不採用案・未決事項と元PR/Commitへのリンクを残す。

- [PR #13の設計比較・後続候補](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7064167781)
- [PR #13のScope訂正と次段階への引継ぎ](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7080131192)
- [Loading UXに関する製品要件の更新](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7062290386)

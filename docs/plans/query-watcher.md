# Query Watcher — committed data synchronization and UI reactions

> Status: Proposed implementation scope. Owner と Principal Architect の合意した方向性。細部の React runtime contract は実装・独立 Review で検証する。

## 起点と目的

Base: `58a4f3407cb44d5b8cc83aeee1a07f05cbb5add7`（#32 Create 統合、#33 UI orchestration formatting 統合後）。

HomeJourney と PlanList は既に同じ Query Execution を利用するが、それぞれ `failureId` と useRef / useEffect による失敗通知の重複排除を持つ。これを `useQueryWatcher` に集約し、次の Detail / Edit に必要な data synchronization の入口も、現行契約に照らして確立する。Command Watcher とは同じ命名語彙を使うが、Command の invocation-specific completion を Query に流用しない。

## 実装方向

- `src/framework/cq-execution/query/useQueryWatcher.ts` を導入し、`useQueryWatcher(query, { onDataUpdated, onFailure })` を公開する。必要な型は同一責務の範囲で命名する。
- onDataUpdated は **commit された利用可能な data の初期観測および変更の観測**。undefined は通知しない。null が Data の正当な値なら通知対象。同じ data 参照の再取得や completedAt の変更だけでは通知しない。data が消去された後に同じ参照が再び利用可能になった場合の扱いも明文化・検証する。初期 data、保持された data、scope 切替を区別し、古い scope の遅延結果を通知しない。
- onFailure は受理され commit された failureId を根拠に、同一失敗の再描画や Effect 再 setup による重複を避ける。異なる failureId は Error instance が同じでも区別する。再取得中の retained error を新規失敗にしない。UiError.from で UI boundary の安全な Error に変換し、元の QueryExecution.error は変更しない。
- React の Effect / Effect Event と必要最小限の ref を候補とする。最新 committed callback、callback identity の変化、optional callback の登録・解除、Strict Mode setup/cleanup、Suspense で隠れた subtree、実際の remount の意味を説明する。通知は commit observation であり、未 commit の中間状態や全 invocation の通知を保証しない。SSR 中に Effect が動作すると主張しない。Callback の例外の扱いも Operation failure と分離する。
- 取得結果を別 state へ複製して宣言的表示に使わない。onDataUpdated は独立した編集 Draft の初期化・置換等、明示的な synchronization に限る。編集保護そのものは将来の Edit 側の責務。
- HomeJourney / PlanList の失敗監視を置換する。既存の表示文言、Home の active notice reuse、List の失敗ごとの通知、Focus 復帰、Retry / Refresh、Loading の挙動は保つ。Focus の汎用化は別 Task。completedAt は Home の既存基準日用途を維持する。

## 検証

- 実 React mount test: initial undefined / available data / null、同一参照・新参照、retained data、failure / recovery、同一 Error の連続失敗（Pending commit の省略を含む）、scope 変更、古い結果、unmount、Strict Mode、callback 更新、Suspense / commit 境界。必要に応じて実装可能性と制約を記録する。
- Home / List の existing UI regression: 初回失敗、Retry/Refresh、連続失敗、成功、通知 Close・Focus、画面遷移、既存 overlay、JST 基準日の維持。
- lint / typecheck / test / build と変更された実 UI の browser 確認。未検証範囲を明記する。
- QueryExecution / Watcher の JSDoc と設計記録を整備し、現行契約と新規契約を区別する。

## 対象外

新規 Detail / Edit、TanStack Query / Cache / SSR Query への移行、Command Watcher の改造、UI Support の一般整理、README の文体更新。UI Support 整理 PR と HomeJourney / PlanList が重なるため、Query Watcher を先に統合し、後続側が main を取り込んでから重複箇所を変更する。両 PR の独立した検証を保つ。

関連: [Query Execution の設計変遷](../architecture-evolution/travel-plan-query-execution.md)、[Command Execution の設計変遷](../architecture-evolution/travel-plan-command-execution.md)。

## 実装契約と検証記録（2026-12-11）

### 採用した構造

- [実装 a718caa](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a718caa5e50f276ba3d29fa542c5d87d3f6ab4e5): `useQueryWatcher` を Query 側に独立導入。既存 `useQueryExecution` の取得、scope、cancel、snapshot、refresh 契約は変更しない。Command CompletionSource を流用しない。
- `useEffect` の依存は data / error / failureId と各 callback の有無。最新 committed callback を `useEffectEvent` から呼ぶ。Effect を起点に UI reaction が行われるため、既存画面の passive effect のタイミングを維持する。毎 render の options / Execution object の identity は観測単位としない。
- Data の比較は React の dependency comparison と同じ Object.is。初回 available value、参照変更、undefined を観測した後の再出現を通知し、null も通知対象。retained data・completedAt だけの変化は再通知しない。現行 Execution の取得対象切替は初期 undefined を commit してから取得を開始するため、同一参照を返す別 scope も再観測する。独立した複数の既に取得済み Execution を一つの Watcher に交互に渡す用途で、同一 data identity でも個別通知する契約は設けない。必要なら caller が論理的な観測 scope を分ける。
- Failure は committed failureId と Error の両方を要する。Pending 中は ID が undefined となる。最後に通知した ID を保持し、Effect 再 setup で再通知しない。異なる ID は同一 Error でも通知する。UiError.from で UI-safe な Error へ変換するが Execution の Error は保持する。
- Optional callback が未登録なら現在の観測を消費しない。登録時にまだ通知していない現在値を届ける。登録解除・差替え・再登録だけでは通知済み値を replay しない。未登録期間の過去の data / failure 履歴は replay しない。Data の変化・消失を観測すれば次の現在値を通知できる。
- ref は観測済み値と通知済み ID を記録するだけであり、描画用 State、取得の outcome、cache、完了イベントを保持しない。callback が同期 throw / Promise rejection した場合は console.error で診断し、取得結果の変更や再送・同じ通知の自動 retry はしない。
- Strict Mode の setup 再実行は ref を維持し、実 remount は新しい初期観測。SSR と未 commit の render では通知しない。Suspense の非表示期間は passive effect の実行可能性に従い、全中間状態の観測・visible-only notification を保証しない。Command の layout-effect subscription の寿命とは別。
- HomeJourney / PlanList の個別 failureId deduplication を置換し、画面固有の通知文言、active notice reuse、Close・Retry・Refresh の Focus 操作は維持。Data は宣言的 UI に直接使用し、onDataUpdated による重複コピーを導入しない。将来の Edit の Draft 置換・編集保護は caller に残す。

### 実行証拠

- [回帰 Test 2cdf83e](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/2cdf83eaffc50cb9859434fde5f9723b657152d3) の [通常 CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48636735737): locked install / Lint / Typecheck / 271 runtime tests（fail 0 / skip 0）/ Production Build 成功。実 React + happy-dom で初期観測、null、同一参照、retained data、消失後の再出現、optional callback、Strict Mode、SSR、未 commit の Suspense transition・同一値再表示・remount、Reaction failure、実 Query scope / stale result / unmount、Pending commit を省略する同一 Error の連続失敗を確認。
- 一時 Chrome 診断の固定 SHA [f9f59ba](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/f9f59ba54b97e36f7e0fe59e446d9920657416dc)・[診断 source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/f9f59ba54b97e36f7e0fe59e446d9920657416dc/scripts/diagnostics/query-watcher-browser-probe.mjs)・[CI entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/f9f59ba54b97e36f7e0fe59e446d9920657416dc/tests/query-watcher-browser-probe.test.mjs)・[CI 48637225655](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48637225655)。Production / Development 両 mode で `NE_QUERY_WATCHER` の Home と List の各シナリオが成功。全 272 runtime tests（fail 0 / skip 0）、Lint / Typecheck / Build 成功。
- 実 browser の Home 初回 failure、Retry、active notice reuse、手動 Close、Focus 復帰、成功、List の失敗 ID ごとの通知、Close、Refresh、成功、retained cards、Loading / inert、Header からの route 切替、中断された旧 GET の遅延失敗の抑止を確認した。成功時は実 API GET 200、失敗は browser 内の fetch instrumentation が 503 Response を返す制御診断（Server 起因の障害再現ではない）。実 UI / Provider / HTTP translation / Watcher を通し、製品 route や API は変更していない。JST 境界の既存 Test は維持。Chrome は 390×844、reduced motion 設定、Keyboard Enter を使用。
- 一時診断 script と CI entry は固定 SHA の証拠に残して除去し、恒久 Test を維持する。最終 HEAD の通常 CI・CodeQL と独立 Review は別途確認する。

### 制約

実機 Touch / Pen、OS IME、Safari / Firefox、Screen Reader、全 network / router / Suspense scheduling の組合せは未検証。診断は happy-dom と CI 上の実 Chrome を区別する。ChatGPT の一時環境では GitHub の DNS 解決ができず Node 22.16.0 が Repository の Node 24.22.3 と異なったため、locked install / 実行検証は GitHub Actions を利用した。IntelliJ CLI は実行していない。#35 の UI Support の変更は本 PR に含めない。Merge は Owner 判断。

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

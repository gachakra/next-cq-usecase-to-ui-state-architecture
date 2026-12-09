# Travel Plan Command Execution — 設計変遷と現行の制約

> 2026-12-10 — #31 の基盤統合と #32 の Create Vertical Slice の検証を経た記録。現行の React State ベースの実装と利用契約を説明する。すべての Framework / priority / UI 構成に対する等価性を主張するものではなく、今後の比較検証の基準とする。

## 1. 背景と責務

Query / Command は UI に依存しない Application Operation である。Ne の初期独立設計を経て、Create に必要な Framework-independent な Domain / UseCase / Repository / Error / HTTP 契約等を固定 Nu source から直接移植・適応した。Execution は React に合わせて構築した。移植範囲・差分は [移植記録](../plans/travel-plan-create-migration-record.md) を参照する。

- [CommandUseCase](../../src/framework/cq-execution/usecases/CommandUseCase.ts) は命令的な操作契約。
- [useCommandExecution](../../src/framework/cq-execution/command/useCommandExecution.ts) は Mount scope の単一 State Snapshot と stable CompletionSource を所有。
- [CommandExecution](../../src/framework/cq-execution/command/CommandExecution.ts) の表示用 data / error / status / pendingCount / flags は Snapshot から導出する。個々の `execute` は invocation-specific な Success / Failure の Completion を返す。
- [useCommandExecutionWatcher](../../src/framework/cq-execution/command/useCommandExecutionWatcher.ts) は Completion を命令的な UI Reaction へ接続する。表示のために結果を別 State へコピーしない。

Command は Query の stale suppression / cancellation を流用しない。後発 Invocation や clear で進行中 Operation を無効化しない。Reaction の失敗は Application failure へ変換しない。

## 2. React の Update Priority と Aggregate Pending

内部 Snapshot は `pendingInvocations: ReadonlySet<symbol>` と最新完了の `outcome` を持つ。各 Invocation は独立した ID を発行し、開始時に追加、完了時に同じ ID を削除する。Updater は純粋とする。

単純な count の加減算では、低 priority の開始更新が未適用の間に別 Invocation の完了更新が適用された場合、別の実行の count を誤って減らし得る。Set は ID 単位の追加・削除によって rebase 時の誤減算を避ける。しかし、未適用の React 更新まで公開 Snapshot に同期反映するものではない。

### 実証された制約

[特性 Test: 低優先度の B が未完了でも A の完了で Success が commit され得る](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/3b06dac3185cd01c8f7ae4e1d2fed9be52f068c3/tests/command-execution.test.mjs#L429-L484) は実 React / ReactDOM と Suspense / startTransition を利用する。B の開始更新を含む Render を rebase 時も gate で保留した条件で、以下を観測した。

| 時点 | commit 済み State | 実 Operation |
| --- | --- | --- |
| A 開始 | Pending / 1 | A 実行中 |
| B を Transition で開始し Render 保留 | Pending / 1 | A・B 実行中 |
| A 完了、B の rebase も保留 | Success / 0、data=A | B 実行中 |
| gate 解放 | Pending / 1、data=A | B 実行中 |
| B 完了 | Success / 0、data=B | 全件完了 |

A / B の Completion と返却 Promise はそれぞれ独立して成立する。これは React の公開 Snapshot と実時間の Operation 集合が異なり得ることを示す。Set の採用は全 priority を跨いだ厳密な実時間 aggregate の保証ではない。

現行の利用方針は Command 開始を通常 UI Event に限定し、Navigation のみ Transition の候補とすること。これもあらゆる実行条件の同期状態を保証するものではない。同期的な二重 submit 防止は画面の独立責務として扱う。表示用 pending の ref mirror、Updater 内の副作用、強制同期による補正は導入していない。

## 3. Mount Lifetime と Subscription Lifetime

Command の State Snapshot と Completion の発行は別である。CompletionSource は stable な購読 identity を所有するが、過去の結果を保存・再生するための State を持たない。

Watcher は Layout Effect の setup から cleanup まで購読し、Effect Event から最新 committed Callback を読む。Command の完了と React State の commit は別のため、Reaction は渡された invocation-specific な値を使用する。

[特性 Test: Suspense の非表示期間は Watcher の購読だけ解除する](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/3b06dac3185cd01c8f7ae4e1d2fed9be52f068c3/tests/command-execution.test.mjs#L486-L600) では、Execution owner と外側の Watcher を維持したまま、既に表示された内側の Watcher を Suspense により非表示にする。

| 時点 | 内側 Watcher | 外側 Watcher | Operation |
| --- | --- | --- | --- |
| 通常表示 | 購読有効 | 購読有効 | Completion を両方へ通知 |
| Suspense fallback | cleanup、購読解除 | 購読有効 | 開始済み Operation は継続 |
| 非表示中に Success / Failure | 受信しない | 個別に受信 | Promise / Result は成立 |
| 再表示 | setup、再購読 | 継続 | 過去 Completion の replay なし |
| 次の Completion | 受信 | 受信 | 新しい Invocation は通常どおり |

したがって、Component / Execution の Mount が維持されていても Watcher の購読が継続するとは限らない。必須 Toast / Focus / Navigation は必要な購読期間を確保できる場所に配置する。購読解除は Operation の取消や開始済み Reaction の取消を意味しない。Replay Queue は導入していない。

## 4. Create UI での適応

[PlanCreate](../../src/ui/components/TravelPlan/PlanCreate/PlanCreate.tsx) は Form / Command / Navigation の責務を分離している。

- Command は通常 submit Event で開始する。同期 gate は同一 Render の二重起動を防ぐためのもので、表示用 State の正本ではない。
- Form の編集 metadata は `PlanCreateDraft` にまとめ、Command の表示は Execution State から導出する。必須 Completion Watcher は個別 Field や Loading Dialog の Mount に委ねない。
- 保存成功後は Navigation Phase を通常 priority で開始し、Router 操作のみ Transition に入れる。保存済み Operation の成功と Navigation の成否は別である。
- 全画面抑止は保存中と遷移開始後に継続し、Route 切替で遷移先の Query Loading に移る。遷移しない場合の有限待機と Navigation-only retry は再 POST を意味しない。

#32 では実 Next production / development と Chrome による正常・失敗・再送・Navigation recovery / late commit・操作抑止等の検証、恒久 Component Test を追加した。全 OS / Browser / Runtime scheduling 条件で成立するという保証ではない。

## 5. 検証と今後の比較

- [#31 初期実装・Principal Architect 確認](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#issuecomment-7523099653)
- [#31 基盤独立 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#pullrequestreview-6247497174)
- [#32 最終独立 Review（固定 HEAD 3b06dac）](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/32#pullrequestreview-6264724252)
- [実装計画・検証経緯](../plans/travel-plan-create-and-command-execution.md) §11.1 / §11.3 / #32 Checkpoint
- [恒久 Command 特性 Test](../../tests/command-execution.test.mjs)

今後、Detail / Edit の Query と Command の協調や、より厳密な aggregate / 購読要件が発生した場合は、現行 React State、External Store、TanStack Query 等を同じ意味契約・製品要件で比較する。現行実装を理由なく変更する必要はなく、別機構の採用は未決である。Library が提供する Execution Mechanism と Application Operation の責務分離は別の判断とする。

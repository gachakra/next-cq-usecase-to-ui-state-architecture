# Presentation and UI Support refinement

> Status: Proposed implementation scope. 実在する利用箇所と責務に基づく一括整理。挙動を変更する候補は別途理由・差分・検証を明示する。

## 起点・目的

Ne base: `58a4f3407cb44d5b8cc83aeee1a07f05cbb5add7`。比較する Nu の固定 source: [b6130c8b](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/tree/b6130c8b92022d761fcb1e62ae4d5915b266cd0b/app/ui/support)。
既存 Home / List / Create の実装で Component に残る UI policy・pure Presentation operation・汎用 UI Support を適切な所有場所へ整理する。Framework 非依存の同一契約は Nu のコードを積極的に再利用する。React / Next.js の lifecycle と製品挙動を尊重し、利用されない API や Nu 専用 Hook を移植数のために追加しない。

## 実施する変更

1. 日付: Nu の `app/ui/support/date/formatters/TokyoYmdFormatter.ts` を Ne の `src/ui/support/date/formatters/TokyoYmdFormatter.ts` へ直接移植する。既存 `DateTimes.formatYmd(new Date(completedAt), TokyoYmdFormatter)` を Home の利用箇所で使用し、`japanDateFormatter` / `japanCalendarDate` を廃止する。gregory / latn / padding の既存契約を使用し、JST 日付境界の tests を維持・拡充する。現在の Home は Query の取得完了時点の暦日を基準とするため、時計更新を導入しない。
2. `PlanCreateDraft.ts` を TravelPlan kernel の `presentation/view-models/` へ移動する。Form の唯一の入力正本、titleResolved、Highlight key、immutable operation、日付確定境界を維持する。React Hook、DOM、Router、Toast を入れない。import / tests / boundary rules を更新する。Component 固有の navigation / submit gate / focus は移さない。
3. `selectHomeJourneyPlans` を TravelPlan kernel の Presentation に移動する（`presentation/selectors/selectHomeJourneyPlans.ts` を第一候補）。today を明示入力とする純粋な Home 向け選別。ongoing / upcoming の順序・最大3件・安定した同順位を維持する。Domain invariant や Application orchestration にしない。
4. `PlanCreate.tsx` の deprecated FormEvent を、実際の lockfile / installed React type definitions で確認した上で form submit に対応する型（React SubmitEvent を第一候補）へ変更する。ChangeEvent へは機械的に置き換えない。preventDefault、送信境界、二重送信 gate を維持する。
5. LoadingLabel: Home / List / Create に実在する取得・保存文言を `ui/support/feedback/LoadingLabel.ts` に整理する。Nu の named vocabulary を再利用するが未実装操作の label は先取りしない。複数の loading reason を選ぶ必要がない場所に Vue computed 相当の汎用 Hook を作らない。

## Nu UI Support の一括比較・追加候補

| Nu abstraction | 今回の扱い |
| --- | --- |
| TokyoYmdFormatter | 直接再利用。上記必須。 |
| isKeyboardClick | Native MouseEvent を受ける純粋な判定を再利用する有力候補。Ne の React event.nativeEvent から接続し、Picker / Highlight の detail === 0 と実 Pointer の識別を比較。AT / programmatic click も含み得ることを明記。 |
| OptionPointerSelection | 既存 Ne Picker の gesture と比較し、意味のある共通化を検討する。Nu の object identity / pointerup / duration、Ne の RegionId / scrollTop / pointercancel / click の契約は異なる。単純な置換は禁止。既存動作を守るため必要な適応と test を示す。既存の touch/pen 長押しや pointer 判定を変更するなら別の挙動変更として説明。 |
| useKeyboardRetryFocus | Vue 版そのままは不可。Home / List の retry / refresh focus と、Picker / Highlight の removal focus に実際の共通責務があるか調べ、React commit 後に一度だけ意図を消費する小さな helper / hook が自然なら導入。画面ごとの移動先・操作可否は caller が所有。抽象化のために Query State をコピーしない。 |
| LoadingLabel / useLoadingLabel | 実利用の label は再利用。複数条件・優先順位選択は具体的な利用箇所がある場合のみ純粋な導出として実装。 |
| readDestinationRegionQuery | Ne に既存移植済み。重複追加しない。 |
| RouteName | Nu 固有 named route の直接移植は不要。Ne の複数箇所の実在する公開 pathname・動的 URL 生成・テスト経路の違いを調査し、適切なら UI navigation policy を共通化。Query identity と混同しない。 |
| useTodayYmd / UtcMonthDayFormatter | 現状 Home の取得完了時点の暦日契約 / PlanCard の表示に変更を持ち込まない。日付表示や日付 rollover の具体的要件がある時に再検討。 |
| CurrencyFormatter / JpyCurrencyFormatter | Budgeting 実装時。現時点に利用箇所なし。 |
| Toast / createToastAdapter | Vue inject / app plugin / vue3-toastify 依存。Ne の既存 notifyError / notifySuccess と library ownership を維持。移植のための別 Provider や notification state は作らない。 |

追加調査: `planCover`（現在の illustration mapping は UI asset policy。Domain や transport へ移さず、責務の独立性が明確なら UI 側へ整理）、既存 `focusAndReveal` の適切な分類、Component 内の他の pure logic・定数・React interaction helper。既存ファイルを広く棚卸しし、実際の共有・責務境界・移植可能性があるものは同 PR 内で整理してよい。候補ごとに採用 / 見送り理由を記録する。

## 検証・並行作業

- Query Watcher PR とは独立 branch / worktree。日付 formatter、Draft、型などの独立箇所は並行可能。ただし HomeJourney / PlanList を両側で同時編集しない。Query Watcher の統合後に最新 main を Merge Commit で取り込み、その API・既存挙動を前提に整理する。履歴を書き換えない。
- テスト対象: JST 日付境界、選別順、Draft immutability・title resolution・Highlight key・Native date の確定、送信の二重起動防止、Loading 表示、Keyboard / AT / mouse / touch / pen / scroll / pointercancel、Focus 継続と操作による移動の尊重。変更した責務に応じ Unit / Component / Browser test を追加・維持する。
- lint / typecheck / test / build、既存 Preview / SSR / Hydration / navigation の変更箇所の回帰、実 Browser。未検証範囲を記録する。
- 新規画面、製品 UI/CSS の無関係な変更、未利用の abstraction、大規模な Execution の作り直しは対象外。意味ある単位で commit する。

## 成果物

変更前後の責務・配置・Nu から直接再利用したもの・適応したもの・見送ったもの・根拠を PR または設計記録に残す。既存の製品要件・公開契約を保つ。

## 先行実装と比較記録（2026-12-11）

#34 と並行しても競合しない Create 周辺のみ先に変更した。HomeJourney / PlanList は #34 の Owner 承認・Merge 後に最新 main を Merge Commit で取り込んでから変更する。

| 項目 | 判断・根拠 |
| --- | --- |
| PlanCreateDraft | [99f307b](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/99f307b439d2a54ee0496860188f8a9a896b35e9) で TravelPlan kernel の `presentation/view-models/` へ blob 同一のまま移動。入力・生成履歴・row identity を扱う純粋な Presentation の Model。DOM / Router / Execution は依存先に含めない。テスト import の追補 [f6494c8](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/f6494c8b4898cb8f1bc5a1db986be8a1bfbdf616)。依存境界 Test を追加。 |
| SubmitEvent | [570d203](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/570d2032caf82d502b5f4bd0d94a7bd017d65ff3) で React の `SubmitEvent<HTMLFormElement>` に型だけ変更。lockfile の `@types/react` は 19.3.0、[CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48637962814) で型検査と Build を含め成功。実行環境の installed declaration の直接確認は後続検証で補う。 |
| isKeyboardClick | [a2ca90d](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a2ca90dd4b49f5dca01775ed5b4271fb3156d434) で Nu 固定 source を直接再利用。React synthetic event の nativeEvent を渡す。detail 0 でも非空 pointerType の mouse / touch / pen は Keyboard 相当と判定しない。この狭い分類の修正は、Picker の gesture guard 迂回と Highlight / Picker の不要な削除 Focus intent を防ぐ。AT / programmatic click も Keyboard 相当になり得ることは Nu 契約と同じ。通常の Pointer 選択条件・選択時機・Focus の移動先は変更しない。純粋判定と Component Test を追加。実 Browser 検証は #35 全体の統合後。 |
| OptionPointerSelection | 固定 source を確認。Nu は object identity / pointerup release / Touch・Pen の 500ms duration を要求し、Ne は RegionId / scrollTop / movement / pointercancel / click を用いる。直接移植は挙動変更を伴うため見送り。現時点で Ne の gesture に別 consumer はなく、共通機構の先行追加はしない。 |
| useKeyboardRetryFocus | 固定 source は Vue watch / nextTick / modal interaction release の契約を持ち、Ne の passive/layout effect と同一ではない。直接移植は見送り。実在する Home/List の retry/refresh intent と Picker/Highlight の removal intent の小さな共有責務は #34 統合後に検討する。 |
| LoadingLabel / useLoadingLabel | 既存 fetch/save の2文言を採用予定。現時点では複数 pending reason の優先順位選択がないため Vue computed 相当の Hook は不要。Home/List の編集は #34 統合後。 |
| TokyoYmdFormatter / selector | TokyoYmdFormatter は固定 source を直接再利用し、DateTimes.formatYmd と組み合わせる。Home の取得完了時刻・選別結果を維持するため #34 統合後に Home と tests を合わせて変更する。 |
| UtcMonthDayFormatter / useTodayYmd | PlanCard の YYYY-MM-DD 表示と Home の取得完了時点基準を変えない。現在の要件に利用箇所がないため見送り。 |
| CurrencyFormatter / JpyCurrencyFormatter | Budgeting 未実装のため見送り。 |
| RouteName / readDestinationRegionQuery | Nu named route は Next filesystem route と異なるため直接移植しない。既存 Ne decoder の契約を維持。公開 pathname の共通化は現在の参照箇所と開発用 routing の境界を確認して判断する。 |
| Toast / createToastAdapter | Vue inject / Vue3Toastify app lifecycle を移植しない。Ne の既存 React-Toastify Stack、通知寿命、Close / Focus を維持。 |
| PlaceIllustration / planCover | Nu は PlaceId と import 済み asset、Ne は一覧 projection の visit name と public asset filename であり契約が異なる。直接置換しない。現時点の唯一の consumer は PlanCard であり、将来 Detail 等に利用箇所が生じた段階で UI asset policy の配置を再評価する。 |
| focusAndReveal | 現在の所有場所は feedback だが、汎用 DOM Focus / Scroll 操作。#34 統合後に全 caller を調べ、interaction への分類変更を検討する。 |

上記は先行実装・比較時点の記録であり、#35 の最終受入を意味しない。#34 を先に独立 Review / Merge し、その後 #35 の残件、Browser 回帰、最終 CI・独立 Review に進む。

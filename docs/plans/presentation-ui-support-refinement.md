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

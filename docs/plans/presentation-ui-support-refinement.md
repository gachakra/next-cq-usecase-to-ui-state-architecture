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

## #34 統合後の実装と回帰検証（2026-12-11）

#34 は羊の独立 APPROVE と Owner 承認を経て [911809a](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/911809ad40d9291f680dd7fb833dc7b2ec55640b) で main に統合した。#35 は [170fb71](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/170fb71f719f730e7ec51686e840c72e28d8bb79) で main を Merge Commit として取り込んだ。両側の変更パスに重複はなく、履歴の書換えはない。

### 確定した実装範囲

| 項目 | 実装・判断 |
| --- | --- |
| TokyoYmdFormatter / Home selector | [599c2ee](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/599c2eed9c548375c88fb65a10a801e54290d0bf)。Nu の Formatter を同一 Blob で採用。DateTimes.formatYmd と組み合わせ、Query completedAt を基準とする既存契約を維持。japanCalendarDate を除去し、selectHomeJourneyPlans は TravelPlan presentation/selectors に移動。JST 境界・gregory / latn・年の固定幅・既存選別順の Test を維持・追加。type-only の Place Domain 依存も含めた graph test に修正した。 |
| LoadingLabel | [472f7c4](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/472f7c434234ac695f1e16a9d0f107c7ca237412)。現行の fetch / save だけを named value として採用。未使用 label / useLoadingLabel は導入しない。LoadingRegion と BlockingLoadingDialog は label を受け取る汎用 UI のまま。 |
| focusAndReveal | [400e124](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/400e124cd6553007149b58ad4fce4c22921962e7)。汎用 DOM Focus / Scroll 操作を interaction へ同一 Blob で移動。通知だけでなくフォーム・Picker・Retry から参照する責務を明示。 |
| useQueryRefreshFocus | [616f5f5](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/616f5f5d6590aab577ac6c4835012dd2e069e713)。Nu の watch / nextTick / Modal release 契約は直接移植しない。Home/List の受理された refresh に対応する Focus intent を ref に記録し、既存と同じ pending / success の commit 後に消費。Focus が body に戻った場合だけ復帰する。元の Control の Focus を基準とするため Keyboard 限定に変更しない。Home の成否別 target、List の成功時のみの target は caller が選ぶ。Query State を複製せず、Query Watcher の契約も変更しない。Pending commit が省略され成否も変わらない場合の既存 Focus 契約は拡張しない。 |
| useRemovalFocus | 同じ commit。Picker / Highlight の実在する削除後 Focus intent を共有。Keyboard 相当の click、次／前 item の identity、DOM commit 後の一度だけの消費を担当。item の削除、配列順序、最後の item の target、ref map は caller が所有する。disabled・別 Control への Focus 移動は尊重。Retry と削除の異なる lifecycle を一つにまとめない。 |
| RoutePath | [51fc609](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/51fc609607d38ba669c9835a237418c53743777f)。既存の公開 Home / List / Create / PlaceList の URL と既存 detail link の segment encoding を所有。Nu RouteName の移植ではない。未実装 route の存在を保証せず、API URL・Query identity・filesystem routing・Test Rewrite を含めない。Test Harness の公開 pathname との一致を Test し、Proxy が UI に依存する構造にしない。 |
| OptionPointerSelection / planCover 等 | 先行記録の見送り理由を維持。Picker の gesture duration / release / scroll 条件を変えず、単独 consumer のため別 gesture abstraction は作らない。planCover は現行 PlanCard の asset policy に留める。Nu の14 UI Support ファイル全てを固定 source で確認済み。 |

直接移植した TokyoYmdFormatter / isKeyboardClick、移動した PlanCreateDraft / focusAndReveal は移植元・移動元と同一 Blob 内容であることを確認した。実装・テストを追加しても Query / Command の意味契約・Provider・HTTP・製品 UI/CSS・Workflow は変更していない。

### 検証証拠

- [恒久 Test の最終製品 SHA 403c3f9](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/403c3f9a0f48a9be8fa39508babe2c5499b24b02)、[通常 CI 48648120219](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48648120219): locked install / Lint / Typecheck / 282 runtime tests（fail 0 / skip 0）/ Production Build 成功。既存 #34 の Test を維持し、JST formatter / selector、Draft boundary、pointer origin classification、Picker・Highlight component、RoutePath / test routing、実 React + happy-dom の Query refresh focus intent の検証を追加した。
- [初回診断 9cd0de8](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48648255854) は旧 Create 診断の native date focus 設定不足で失敗。実装 #32 で既に確定した blur / submit 境界を再現するため診断だけを修正。
- [修正診断 94bd81a](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48648330181): Production の Home / List / Create、touch scroll / cancel / tap、422 / trace / focus、POST 201、navigation recovery、native month keyboard と2つの日付確定経路、Picker の viewport をすべて確認。Development Home / List も成功。Development Create の極短 viewport の Toast Close geometry に失敗したため、CSS / 製品変更なしで resize 後の計測 timing を切り分けた。
- [再診断 SHA 2875805](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/28758052e87e146c1201b6532098ae16399f8db8)・[CI 48648841311](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48648841311)・[診断 source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/28758052e87e146c1201b6532098ae16399f8db8/scripts/diagnostics/presentation-ui-support-browser-probe.mjs)。再診断は成功（後続 SHA でも再検証済み）。既存検証条件を緩めず、resize 後に一度の focus / scroll を行い可視性の観測を安定させる。installed @types/react の FormEvent deprecated / SubmitEvent declaration の確認も含む。製品 src tree は 403c3f9 から同一。
- Browser failure の 503 は Browser 内の制御応答、Create 422 / 201 は実 API。成功 GET は実 API。物理 Touch / Pen、AT、OS IME、Safari / Firefox、Screen Reader、全 timing / viewport の組合せは未検証。Chrome の touch emulation と happy-dom の pointer event test を区別する。
- ChatGPT 一時環境は GitHub の DNS 解決不可、Node 22.16.0（Repository は 24.22.3）。locked install / runtime / browser は GitHub Actions を利用。IntelliJ CLI は利用できないため限定 Diff の目視確認を行い、IDE の出力と完全一致するとは主張しない。
- 当時 #35 は Draft のまま、一時診断コードの除去、最終 HEAD の通常 CI / CodeQL、独立 Review が残っていた。後続の結果は以下に記録する。
Merge は Owner 判断。

### Owner 指示による命名整理

UI feedback の Toast に自明な `Application` 接頭辞を付けない。`ApplicationToast.module.css` を `Toast.module.css` に、`applicationToastContainerOptions.ts` / export を `ToastContainerOptions.ts` / `ToastContainerOptions` に変更した（Owner 指示により PascalCase に統一）。CSS 内容・設定値・通知操作は維持し、Shell / NotificationClose / 依存境界 Test の参照を更新する。Coding Rules にも意味のない修飾語を避ける方針を追記した。CSS Modules の生成 class 名はファイル名変更に伴い変わり得るため、改名後の Browser 回帰も確認対象とする。

### Owner 指示による Toast API の Concept-owned Operations 化

既存 `notifyError` / `notifySuccess` は同一の Toast 概念の Operation として `ui/support/feedback/Toast.ts` の `Toast.error` / `Toast.success` に統合する。独立した Function-primary module を維持する理由がなく、Named Concept の IDE discoverability と Policy ownership を明確にする。Nu の公開語彙を参考にするが Vue injection / app registration を移植せず、現在の React-Toastify に直接適応する。既存の ErrorNoticeOptions、戻り値 Id、active notice の再利用、success の 2500ms / pause / close、NotificationClose の callback を維持。Home の notice ID は `ReturnType<typeof Toast.error>` とし、画面固有の Focus / notice identity は画面に残す。旧 helper module は削除し、Home / List / Create の import と呼出箇所を更新する。依存境界 Test は UI から Toast API を参照し、Toast が Context / Execution に依存しないことを確認する。新しい Provider / Store は導入しない。

### Owner 指示による Loading UI の Concept grouping

`ui/parts/Loading/` を共通の概念 directory とし、`Indicator/`、`Region/`、`BlockingDialog/` に分ける。Directory の文脈から自明な Loading 接頭辞は下位 directory では省略し、利用箇所で責務を識別できる Component 名・Filename は `LoadingIndicator` / `LoadingRegion` / `BlockingLoadingDialog` のまま維持する。Region と PlanList の両方から利用する `LoadingContent` は `Region/LoadingContent.tsx` へ分離し、同じ Props 契約、aria-busy / inert の描画を維持する。型は LoadingContent が所有し、Region は type import で再利用する。Overlay geometry、native modal lifecycle、Focus / scroll lock、label、CSS 内容・Query / Command の所有関係は変更しない。Import と依存境界 Test を更新する。CSS Modules の生成 class 名は移動によって変わり得るため実 Browser で回帰確認する。

### P3 対応 — Query Scope / Outcome Identity

羊の [P3 指摘](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/35#discussion_r4883972289) と Principal Architect の [設計判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/35#issuecomment-7613886674) を受け、Owner 承認のもと Scope / Outcome Identity の限定公開を実装。Scope の寿命と Pending commit 省略による Outcome 観測を別々に解決する。採用契約・代替案は [Query Execution Evolution](../architecture-evolution/travel-plan-query-execution.md) に記録。独立 State、Completion Framework、Nu 側変更を追加しない。実 React / 実 QueryExecution の恒久回帰 Test と既存 Browser 診断で検証する。

Loading 整理後の reviewed HEAD 8880353 は [CI 48725997660](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48725997660) 284/284、Production / Development Chrome、[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/149783742138) 成功。羊による独立 Source / Browser Review も完了（P3 のみ）。上記 P3 修正後の結果は以下に記録する。

### P3 修正後の検証・一時診断除去

P3 修正後の固定 HEAD [199d5e0](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/199d5e036d0ba02d597692f0b8571fac80e04b11) は [CI 48741496111](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48741496111)（job 149834589891）で locked install / Lint / Typecheck / 289 runtime tests（fail 0 / skip 0、一時 Browser entry 1 件を含む）/ Production Build 成功。[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/149834824001) 成功。実 React / 実 Query の恒久追加 Test 5 件を含む。Production / Development Chrome の Home / List / Create、Toast / Focus / Loading / Modal、Touch emulation、日付の blur / submit、Picker viewport、422 / 201、Navigation Recovery の診断が両 mode で成功。診断コードは [固定 SHA の script](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/199d5e036d0ba02d597692f0b8571fac80e04b11/scripts/diagnostics/presentation-ui-support-browser-probe.mjs) と [CI entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/199d5e036d0ba02d597692f0b8571fac80e04b11/tests/presentation-ui-support-browser-probe.test.mjs) に記録し、最終 branch からこの2ファイルを除去する。製品 src と恒久 Test は変更しない。通常 CI / CodeQL の最終 HEAD 確認と羊の独立差分 Review は未完了。

# Michi #next — Application Shell / Branding / UI Feedback

> Status: Planned implementation brief — 2026-11-27。初回は計画文書のみ。

## 現行構成と目的

現行 `src/app/layout.tsx` は html / body / metadata を所有する。HomeJourneyShell と PlanList がそれぞれ MichiHeader と shell を composition し、Header の currentPage は画面から渡される。TravelPlanLoadingRegion / TravelPlanLoadingIndicator は TravelPlan 配下だが業務固有の意味を持たない。PlanList は react-toastify の通知発行・Container・Close UI を直接所有する。これらの実際の責務から共有 Application Shell と汎用 UI feedback の境界を整理する。

## Product / Visual Contract

- 正式な表示名は `Michi #next`。既存の「路」の円形 Brand Mark、Michi の serif typography と既存カラー、サブタイトル `TRAVEL NOTES` を維持する。
- Header のブランド名は `Michi` と `#next` を横並びにし、文字の baseline を揃える。タグは小文字、medium weight、Michi より一段小さい文字サイズ（初回の色付き案の相対比、概ね 80〜85% を出発点とし実画面で調整）。Michi と同じ大きさにしない。タグの色は スレートグレー系（#64748b を参考色とする）。背景との可読性・コントラストを満たすよう調整する。縦組みは必要な箇所で許容するが、今回の Header は横組みを基本とする。
- `TRAVEL NOTES` は既存の小さなサブタイトルとしてブランド名の下に残す。`Architecture prototype` のラベルも表示する。狭幅では無理な詰め込みを避け、既存の折り返し・補助ラベルの省略方針を尊重する。
- Header を sticky（viewport 上端）にし、スクロール中も Navigation を利用できるようにする。背景、境界線、レイヤー、アンカー・フォーカスの見切れ、狭幅での高さ変動を確認する。
- Navigation の文言と順序は「ホーム」「旅行プラン一覧」「場所の一覧」を維持。現在の Route から Active State を導出し、Page ごとの手動指定や同じ意味の State を保持しない。リンクの意味、aria-current、キーボード操作、既存遷移先を尊重する。
- Footer を共通 Layout の所有とし、既存の紙色・余白・罫線・控えめな typography と整合した外観にする。文言は下記の実装要件を参照。Browser title / metadata、ブランドリンクの accessible name も新しい名称と整合させる。

## Loading / interaction policy

- Query 読み込み・再取得中は Header の pointer / keyboard / navigation を利用可能にする。Header の実際の下端から viewport 下端まで全幅の Overlay を表示し、max-width の本文だけに限定しない。Sticky Header の折り返し、resize、scroll、狭幅、focus、Toast の重なりを確認する。対象コンテンツは必要な操作制限を維持する。
- 保存等の離脱を防止すべき実行中の mutation は Header も含む全画面の操作を止める。Loading animation と追加の確認 Modal を同時に表示しない。既に開始した保存の取り消しを意味しない。今回の対象は既存のアプリ内操作制限であり、ブラウザの強制終了・reload 等の完全な離脱防止を保証しない。未保存変更の確認・dirty 判定は後続。
- 読み込みと保存が重なる場合は保存の操作制限を優先し、複数の Overlay を重ねない。既存の取得・保存 lifecycle、失敗・再試行、Focus の意味を変えない。

## Next.js / React 実装要件

- App Router の共有 Layout で Header / Footer / page content の shell を composition する。通常 Page と開発専用 Test Page の双方で共通の外観と操作を維持し、二重 Header / main / Container を作らない。Route Group / root layout / client component の境界は現行 App Router の要件から決める。全体を不要に Client Component 化しない。
- 現在の公開 Route から active を導出する。開発専用 rewrite が表示する公開 URL / test scenario / currentHref の意味、通常リンク・本番 Guard を維持する。未実装の遷移先の機能追加は行わず、既存のリンクを勝手に消さない。
- Footer を共有 shell に追加する。技術表記は `Next.js · React · TypeScript`、補助表記は `Travel domain is provisional` を初期案とし、既存 Visual Identity に整合させる。
- 汎用 Loading UI を `src/ui/parts/` に移す。TravelPlan 固有 prefix を外し、LoadingIndicator と領域/Overlay・content interaction の責務が明確になる命名を選ぶ。CSS Module は対応する描画 Component と colocate する。現行 local / viewport coverage、aria-busy / inert、status / animation / reduced motion、Header 操作を保持。共有 Layout 化で previousElementSibling に依存する geometry 前提が崩れないよう、実測に基づいて自然な境界を選ぶ。Loading Part は特定 Page / TravelPlan / Query の実行を所有しない。
- Toast の通知 API / library 設定等の非描画責務を `src/ui/support/feedback/` に整理する。react-toastify の identity / queue / timer / rendering を使い、独自 Store / timer / notification state を重ねない。Application Scope で初期化・表示し、SPA navigation による Page unmount だけで既存通知を失わない構成を検討・実装する。ライブラリの Container 描画が必要な場合のみ共有 Layout に一つ mount し、必要な最小の client boundary とする。描画ラップが不要なら追加しない。Page 固有の failure reaction と focus 復帰方針は Page が所有し、古い Page の focus callback が離脱後に新画面の focus を奪わないようにする。既存の error 通知、Close / Retry、通知の独立性、配置・スクロールを維持する。
- 将来の保存処理では全画面操作抑止の UX を採用する。現時点で未実装の保存機能、mutation mechanism、汎用 navigation guard を先行実装しない。

## Scope 外 / 後続

Form の Dirty / Baseline、保存可否、未保存離脱確認と保存後の基準更新は [後続課題](plan-list-follow-ups.md) に Planned として記録する。今回の UI shell に新規 Create / Edit / Save、実 Backend、Cache や Query contract の再設計を含めない。既存の他の後続課題の採否・優先順位は変更しない。

## Acceptance / verification

- Home と Plan List の通常 dev / production、開発専用 test routing、直接内部 URL の Guard、公開 URL / test query の挙動を維持する。SSR / hydration、Navigation・Active State、Header のクリック / Tab を確認する。
- Initial load / refresh / failure / retry / empty、スクロール、既存カード保持、Toast の複数通知と close、SPA 遷移後の通知と focus を実ブラウザで検証する。
- Desktop / 320px 前後 / 短い viewport、Sticky Header の実際の下端、resize・scroll、Overlay の全幅、reduced motion、metadata、ブランドの baseline と色のコントラスト、Footer を確認する。
- 現行 AGENTS.md / DESIGN.md / Agent rules に従い、npm lint / typecheck / test / build 等の現行 scripts と diff check、独立 Review を行う。対象 HEAD と実測結果、未検証事項を記録する。Merge は別途 Owner 判断。

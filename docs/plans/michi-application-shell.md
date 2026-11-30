# Michi #next — Application Shell / Branding / UI Feedback

> Status: Planned implementation brief — 2026-11-27。初回は計画文書のみ。2026-11-30の追加決定は末尾を参照。

## 現行構成と目的

現行 `src/app/layout.tsx` は html / body / metadata を所有する。HomeJourneyShell と PlanList がそれぞれ MichiHeader と shell を composition し、Header の currentPage は画面から渡される。TravelPlanLoadingRegion / TravelPlanLoadingIndicator は TravelPlan 配下だが業務固有の意味を持たない。PlanList は react-toastify の通知発行・Container・Close UI を直接所有する。これらの実際の責務から共有 Application Shell と汎用 UI feedback の境界を整理する。

## Product / Visual Contract

- 正式な表示名は `Michi #next`。既存の「路」の円形 Brand Mark、Michi の serif typography と既存カラー、サブタイトル `TRAVEL NOTES` を維持する。
- Header のブランド名は `Michi` と `#next` を横並びにし、文字の baseline を揃える。タグは小文字、medium weight、Michi より一段小さい文字サイズ（初回の色付き案の相対比、概ね 80〜85% を出発点とし実画面で調整）。Michi と同じ大きさにしない。タグの色は インディゴ `#4F46E5`。背景との可読性・コントラストを満たすよう調整する。縦組みは必要な箇所で許容するが、今回の Header は横組みを基本とする。
- `TRAVEL NOTES` は既存の小さなサブタイトルとしてブランド名の下に残す。`Architecture prototype` のラベルも表示する。狭幅では無理な詰め込みを避け、既存の折り返し・補助ラベルの省略方針を尊重する。
- Header を sticky（viewport 上端）にし、スクロール中も Navigation を利用できるようにする。背景、境界線、レイヤー、アンカー・フォーカスの見切れ、狭幅での高さ変動を確認する。
- Navigation の文言と順序は「ホーム」「旅行プラン一覧」「場所の一覧」を維持。現在の Route から Active State を導出し、Page ごとの手動指定や同じ意味の State を保持しない。リンクの意味、aria-current、キーボード操作、既存遷移先を尊重する。
- Footer を共通 Layout の所有とし、既存の紙色・余白・罫線・控えめな typography と整合した外観にする。文言は下記の実装要件を参照。Browser title / metadata、ブランドリンクの accessible name も新しい名称と整合させる。

## Loading / interaction policy

- 画面全体を覆う Query 読み込み・再取得中は Header の pointer / keyboard / navigation を利用可能にする。Header の実際の下端から viewport 下端まで全幅の Overlay を表示し、max-width の本文だけに限定しない。Sticky Header の折り返し、resize、scroll、狭幅、focus、Toast の重なりを確認する。対象コンテンツは必要な操作制限を維持する。
- 保存等の離脱を防止すべき実行中の mutation は Header も含む全画面の操作を止める。Loading animation と追加の確認 Modal を同時に表示しない。既に開始した保存の取り消しを意味しない。今回の対象は既存のアプリ内操作制限であり、ブラウザの強制終了・reload 等の完全な離脱防止を保証しない。未保存変更の確認・dirty 判定は後続。
- 読み込みと保存が重なる場合は保存の操作制限を優先し、複数の Overlay を重ねない。既存の取得・保存 lifecycle、失敗・再試行、Focus の意味を変えない。

## Next.js / React 実装要件

- App Router の共有 Layout で Header / Footer / page content の shell を composition する。通常 Page と開発専用 Test Page の双方で共通の外観と操作を維持し、二重 Header / main / Container を作らない。Route Group / root layout / client component の境界は現行 App Router の要件から決める。全体を不要に Client Component 化しない。
- 現在の公開 Route から active を導出する。開発専用 rewrite が表示する公開 URL / test scenario / currentHref の意味、通常リンク・本番 Guard を維持する。未実装の遷移先の機能追加は行わず、既存のリンクを勝手に消さない。
- Footer を共有 shell に追加する。技術表記は `Next.js · React · TypeScript`、補助表記は `Travel domain is provisional` を初期案とし、既存 Visual Identity に整合させる。
- 汎用 Loading UI を `src/ui/parts/` に移す。TravelPlan 固有 prefix を外し、LoadingIndicator と領域/Overlay・content interaction の責務が明確になる命名を選ぶ。CSS Module は対応する描画 Component と colocate する。現行 local / viewport coverage、aria-busy / inert、status / animation / reduced motion、Header 操作を保持。共有 Layout 化で previousElementSibling に依存する geometry 前提が崩れないよう、実測に基づいて自然な境界を選ぶ。Loading Part は特定 Page / TravelPlan / Query の実行を所有しない。
- Toast の通知 API / library 設定等の非描画責務を `src/ui/support/feedback/` に整理する。react-toastify の identity / queue / timer / rendering を使い、独自 Store / timer / notification state を重ねない。Application Scope で初期化・表示し、SPA navigation による Page unmount だけで既存通知を失わない構成を検討・実装する。ライブラリの Container 描画が必要な場合のみ共有 Layout に一つ mount し、必要な最小の client boundary とする。描画ラップが不要なら追加しない。Page 固有の failure reaction と focus 復帰方針は Page が所有し、古い Page の focus callback が離脱後に新画面の focus を奪わないようにする。既存の error 通知、Close / Retry、通知の独立性を維持する。配置・スクロールは末尾の追加決定に従う。
- 将来の保存処理では全画面操作抑止の UX を採用する。現時点で未実装の保存機能、mutation mechanism、汎用 navigation guard を先行実装しない。

## Scope 外 / 後続

Form の Dirty / Baseline、保存可否、未保存離脱確認と保存後の基準更新は [後続課題](plan-list-follow-ups.md) に Planned として記録する。今回の UI shell に新規 Create / Edit / Save、実 Backend、Cache や Query contract の再設計を含めない。既存の他の後続課題の採否・優先順位は変更しない。

## Acceptance / verification

- Home と Plan List の通常 dev / production、開発専用 test routing、直接内部 URL の Guard、公開 URL / test query の挙動を維持する。SSR / hydration、Navigation・Active State、Header のクリック / Tab を確認する。
- Initial load / refresh / failure / retry / empty、スクロール、既存カード保持、Toast の複数通知と close、SPA 遷移後の通知と focus を実ブラウザで検証する。
- Desktop / 320px 前後 / 短い viewport、Sticky Header の実際の下端、resize・scroll、Overlay の全幅、reduced motion、metadata、ブランドの baseline と色のコントラスト、Footer を確認する。
- 現行 AGENTS.md / DESIGN.md / Agent rules に従い、npm lint / typecheck / test / build 等の現行 scripts と diff check、独立 Review を行う。対象 HEAD と実測結果、未検証事項を記録する。Merge は別途 Owner 判断。

## 2026-11-30 — Application Shell / Feedback の追加決定

[静的 UI Reference Snapshot](../ui-reference/michi-application-shell/README.md) を今回の製品Visual Contractとして用いる。従来の実装計画で異なる記述がある場合、この節の対象に限り本節を優先する。Snapshotは実装Templateではなく、Application更新と同期しない。

### Header / Footer / Metadata

- Headerの生成HTMLは Brand Group（Brand Link と Architecture prototype）・Navigation の2群を基本とする。Brandは左、3メニューは右。Brand Link内は円形「路」、Michiと技術タグのbaseline、下段TRAVEL NOTES。既存のRoute判定、リンク、Accessibility、計測等は保持する。Framework固有のコンポーネント構造・CSS Module等は独立に判断する。
- Headerは幅 max 1240px、左右24px（560px以下14px）、通常上下18px / 16px、44px以上のリンク操作領域、狭幅でメニューを次行に。820px以下は補助Labelを非表示、短いViewportでは縦余白を縮める。実測Header下端をOverlay・Toast・scroll-paddingへ反映する。既存の狭幅での重なり・Focus修正を回帰させない。
- Architecture prototypeは上側のBrand Name/Tagと下側TRAVEL NOTESの中間付近に中心線が来るように少し下げ、0.62rem / weight 600 / letter-spacing 0.2em / uppercase / 999px radius / padding 5px 10px / line-height 1.3とする。背景・文字色は「路」の Brand Mark と同じ Ink / Paper とし、境界線も Ink にする。縦位置は4.8px下げる（2026-12-01調整）。
- Footerは技術表記の意味を保持しつつ、0.7rem / letter-spacing 0.08em / uppercase / padding 24px 0 36px / 狭幅縦並びの共通外観にする。
- HomeのBrowser titleは `Michi #next — Travel plan prototype`、個別Pageは `Page title — Michi #next`。正常ルート・開発用表示のSSR / hydrationでも整合させる。

### Loading / Toast

- Home「旅のつづき」は**一覧のデータ依存領域だけの局所Loading**にする。既存のHero・新規旅の入力/開始操作（存在する場合）、Header、Footer、全一覧へのLinkは引き続き操作可能。ページScrollは許可。見出しを維持し、カード・関連Error/Retry・状態依存操作は適切に制限し、初回でカードがない場合もLoading表示に必要な高さを確保する。実装されていないHome機能は追加しない。
- 局所Loadingは現在の62%より薄い黒ベール36%を出発点とし、既存Indicatorの形状を保ち、局所Spinnerは最大70px・深いローズ `#681938`、文言は Ink `#21312b` とし、Statusの背景Boxを設けずベール上へ直接表示する。背景の変化に対する視認性も確認する（2026-12-01調整）。薄いベールが他の既存Loading Coverageや保存中の全画面抑止へ無条件に波及しないようにする。Loadingの状態は既存Queryから導出し、追加のRequest/State機構を作らない。
- 一覧・詳細等でページ全体を覆うQuery LoadingはHeader下端からViewport下端まで62%のベール、本文操作とDocument Scrollを抑止し、HeaderのPointer/Tab/NavigationとToastの操作は許可する。Scroll位置を不必要に変えず、正常終了・失敗・Route離脱で確実に解除する。小さいViewportや内容の折返しでIndicator/Labelが見切れないようにする。保存中は従来どおり全画面抑止を優先し、追加確認Modalは重ねない。保存機能が未実装なら先行追加しない。
- Toastは本文の通常Flowから外した**Header下の固定浮遊レイヤー**に統一する。通知の出現・消滅で本文を押し下げず、Scroll時もHeader実測下端より下に置く。Desktopは右寄せ320pxのContainerを目安とし、480px以下では全幅、複数通知はViewportの残り高さに収め内部スクロール可能とする。Overlayより手前、Headerを覆わず、Close操作領域44px以上。極端に短いViewportでも閉じる操作とFocusが隠れないこと。エラー通知の持続・閉じる・再試行、SPA遷移後の通知、Page離脱後のFocus非干渉、既存の通知Identity/発行契約を保持する。通知が存在しない時に表示用の高さを占有しない。未実装の成功操作や汎用通知Storeを追加しない。
- 既存のreduced-motion方針はこの変更だけを理由に上書きしない。実装間の追加の挙動差が見つかった場合は報告し、無関係な契約変更は行わない。

### 追加受入条件

- Home / List、該当するDetail・保存画面等で通常・初回Pending・refresh・failure・retry・empty・遷移を確認する。HomeではHeader・全一覧Link・存在する独立入力を実際に操作でき、ページScroll可能。全体Queryでは本文操作とScrollのみ抑止しHeader・Toastは利用可能。解除後のScroll/Focus、Route離脱、既存の保存中抑止を確認する。
- Desktop / 820px前後 / 560px前後 / 320px / 短いViewportでHeaderのBrand/Label中心線・右側Menu・Footer、タグ色、実寸、折返し、文字の見切れ、Contrast、Sticky、Focusを実測。通知の有無・複数表示・Closeで本文の幾何が移動しないこと、Scroll位置、狭いViewportで閉じる操作の露出を実ブラウザで確認する。
- 既存のテスト・文書の契約で旧Coverageや通常FlowのToastを前提にしている箇所は今回の変更範囲で整合させる。最新の対象HEADで実装・検証・独立Review・指摘対応・再Reviewを行い、結果と未検証事項を記録する。MergeはOwner判断。

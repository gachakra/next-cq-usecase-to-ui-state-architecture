# Michi Application Shell — UI Reference Snapshot

2026-11-30 の製品UI設計（2026-12-01の外観調整を反映）時点の静的Reference。ブランド識別用タグ以外のHeader構造・Typography・余白・Navigation位置、Footer、Feedbackの外観とCoverageを示す。

- [Michi #nuxt](index.html)
- [Michi #next](next.html)
- [共通CSS](style.css)

HTMLを直接ブラウザで開ける。初期表示は部分Loadingの例。HTMLのbody属性 `data-example` を `normal` / `partial` / `query` に変更すると通常・部分・画面全体Queryの外観を確認できる。 `data-toast="error"` で固定Error Toastの例を表示する。保存中の全画面Modalは挙動仕様で定め、この静的例では実装しない。

**静的な設計資料であり、実装Template・動作するApplication・検証済みScreenshotではない。** サンプル本文、リンク、通知Close、Spinner、固定Header高さは表示確認用。実アプリでは実測Header高さ、実際のRoute・State・Focus・アクセシビリティ・各環境の既存契約を用いる。局所Overlayは36%、小型Spinnerは深いローズ、文言はInkとし、Status背景Boxを設けない。Prototypeは0.62rem・4.9px下方向の調整とし、Brand Mark と同じ Ink 背景 / Paper 文字色にする。実画面で視認性・収まりを確認する。ブランド色は確定。外部Fontが取得できない場合はFallbackを使う。画像やBrowser測定ログは同梱しない。

実装対象と受入条件は [実装計画](../../plans/michi-application-shell.md) を参照する。製品として要求する見た目・操作を伝えるもので、Framework内部のComponent境界、State管理、Routing、通知ライブラリ、CSSの所有単位は指定しない。

本資料は当時のSnapshotとして保持し、通常のアプリ更新に伴う同期やRuntimeからのimportを行わない。新しい大きなUI設計判断では必要に応じて別のSnapshotを作る。

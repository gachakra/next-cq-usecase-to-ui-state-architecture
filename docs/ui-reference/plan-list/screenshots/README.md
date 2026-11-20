# 旅行プラン一覧 — 製品UIスクリーンショット

このディレクトリには、同梱の静的HTMLを実ブラウザで描画した、**製品UIの外観参照**を収録しています。画像は加工していません。

## 収録画像

| 状態 | Desktop | Mobile |
| --- | --- | --- |
| 通常表示 | [画像](static-normal-desktop.png) | [画像](static-normal-mobile.png) |
| Empty（0件） | [画像](static-empty-desktop.png) | [画像](static-empty-mobile.png) |
| Loading | [画像](static-loading-desktop.png) | [画像](static-loading-mobile.png) |
| Error | [画像](static-error-desktop.png) | [画像](static-error-mobile.png) |

**現在の収録数は8枚です。** すべて現行のHTML/CSSに対応します。ErrorのDesktop/Mobile 2枚は行高修正後に再撮影し、本文の各行位置と文字領域の画素差0を確認しました。通知の位置・寸法・SVG・Focus、Loadingの背景・Spinner・Labelの位置も照合済みです。エッジの最大1階調の微小なRaster差を許容し、すべてのPNG画素が同一であるとは主張しません。

## 撮影条件と検証範囲

- 撮影日：通常・Empty・Loadingは2026-11-19、Errorは2026-11-20
- ブラウザ：macOS上のHeadless Chrome 157.0.8103.79
- Desktop：1440 × 1000 CSS px
- Mobile：390 × 844 CSS px（実機・Touch操作の検証ではありません）
- DPR 1、Zoom 100%、Light、ja-JP、Asia/Tokyo。Google Fontsは読み込み済み
- 通常・Empty・Errorはページ全体、LoadingはViewport全体を保存

個別の撮影時刻・画像寸法・SHA-256は [capture-manifest.json](capture-manifest.json) を参照してください。詳細な撮影条件と未検証事項は [capture-notes.md](capture-notes.md) にまとめています。

各画像は**静的HTMLの描画記録**です。リンク・更新・Toastの終了・Loading中の操作抑止など、アプリとしての動作の検証を示すものではありません。動作仕様は [../behavior.md](../behavior.md) を参照してください。

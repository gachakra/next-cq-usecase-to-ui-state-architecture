# 状態別スクリーンショットの撮影条件

この資料の画像は静的HTMLをChromeで実際に描画したものです。画像は加工していません。通常・0件・Loading・ErrorのDesktop / Mobile、**計8枚**を収録します。ErrorはToastのレイアウト変更後のHTMLをそのまま撮影したものです。

## 撮影条件

| 項目 | 条件 |
| --- | --- |
| 撮影日 | 通常・0件・Loadingは2026-11-19、Errorは2026-11-20 |
| ブラウザ | macOS、Headless Google Chrome 157.0.8103.79 |
| Desktop | Viewport 1440 × 1000 CSS px |
| Mobile | Viewport 390 × 844 CSS px。実機ではなく狭幅での描画確認 |
| 密度・表示 | DPR 1、Zoom 100%、Light、ja-JP、Asia/Tokyo、reduced-motion: no-preference |
| Font | Google Fontsの使用Face読込成功。DM Sans / Noto Serif JP |
| 配信 | 同梱HTML・CSS・SVGを変更せずローカルHTTPで配信 |
| 撮影時 | Font・画像の読込と描画を待ち、ポインタを画面左上へ移動。PNGを直接保存し、加工していない |
| 保存範囲 | 通常・0件・Errorはfull-page、LoadingはViewport全体。SpinnerのAnimationは稼働中の任意の位相 |

## 画像

| 状態 | 表示元 | Desktop | Mobile |
| --- | --- | --- | --- |
| 通常 | `index.html` | [画像](static-normal-desktop.png) | [画像](static-normal-mobile.png) |
| 0件 | `states/empty.html` | [画像](static-empty-desktop.png) | [画像](static-empty-mobile.png) |
| Loading | `states/loading.html` | [画像](static-loading-desktop.png) | [画像](static-loading-mobile.png) |
| Error | `states/error.html` | [画像](static-error-desktop.png) | [画像](static-error-mobile.png) |

個別画像の撮影時刻・Viewport・PNG寸法・SHA-256は [capture-manifest.json](capture-manifest.json) を参照します。

Loadingは背景の透明度とSpinner・Labelの寸法・座標が元画面と一致することをDesktop/Mobileで確認しています。

Errorは2026-11-20 05:03 JSTに、行高修正後のHTML/CSSを変更せず再撮影しました。画像の加工や、ブラウザ内でStyleを上書きした実験画像への置換は行っていません。

Toastの位置・寸法はDesktopで x=1108 / y=20 / 312×100px、Mobileで x=0 / y=0 / 390×76pxとなり、比較対象と一致します。文字の折返し、Error / CloseのSVG形状、Closeの44×44px操作領域とFocus表示も照合済みです。

本文各行の上端はDesktop 38 / 62 / 86px、Mobile 18 / 42pxで比較対象と一致し、本文領域のPNG画素差は両Viewportとも0です。本文が1px上に描かれる差は解消しました。

Toast矩形全体ではDesktop 31200 pixels中28 pixels、Mobile 29640 pixels中24 pixelsに差があり、いずれも最大1階調です。主にSVG外縁の微小なRaster差で、SVG Path・寸法・色・配置は一致しています。この差は形状不一致として扱わない範囲で許容し、全画素の完全一致とは区別します。Close SVGの領域は両Viewportとも画素差0です。

このPackageのHTMLは見た目の参照であり、Notificationの閉じる操作・Navigation・再取得・Modal抑止などの実動作を実装したものではありません。詳しくは `behavior.md` を参照します。

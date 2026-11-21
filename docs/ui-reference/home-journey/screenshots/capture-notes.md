# 静的画面の撮影条件

2026-11-20にGoogle Chrome 157.0.8103.79（headless）、Playwright 1.65.1で実際にブラウザ表示を撮影した。各画像の正確な撮影日時（UTC）、Viewport、PNG寸法、SHA-256は[capture-manifest.json](capture-manifest.json)に記録する。日本時間はUTCに9時間を加える。

- Desktop: 1440 × 1000 CSS px。Mobile: 390 × 844 CSS px。追加の狭幅Normal: 320 × 844 CSS px。
- DPR 1、ja-JP、Asia/Tokyo、Light、通常のMotion設定。新しいBrowser Contextで開き、ネットワーク・Web Font・画像の読込と描画を待つ。ポインターは画面左上へ移動する。
- `static-*.png`は全ページ撮影。Viewportよりページが高い場合、PNGも縦に長くなる。`*-section.png`は同じBrowserの「旅のつづき」要素を直接撮影したもので、画像加工による切り抜きではない。
- 保存後の画像編集・合成・拡大縮小はしていない。

| 状態 | 表示用HTML | 表示条件 |
| --- | --- | --- |
| Normal | `index.html` | `fixtures/sample-plans.json`、基準日2026-10-12、直島→京都→北海道の3件 |
| Loading | `states/loading.html` | セクション内の読込メッセージ |
| Empty | `states/empty.html` | 全件0、最初のプラン作成リンクあり |
| No eligible | `states/no-eligible.html` | サンプルは存在し、基準日2028-01-01では表示対象0 |
| Error | `states/error.html` | Inline Alert・再試行ボタン・エラー通知の静的な外観例 |

画像は全て静的HTMLを開いた表示である。状態遷移・再試行・通知の消去・画面遷移が動作することを示すものではない。各操作の契約は[behavior.md](../behavior.md)を参照する。

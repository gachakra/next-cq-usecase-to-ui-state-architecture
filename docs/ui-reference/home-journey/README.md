# Home「旅のつづき」UI Reference Package

Homeの「旅のつづき」を別実装で再現するための、**Framework非依存の製品UI参照**です。実際にBrowserで開ける純粋なHTML/CSS、原本と同一のSVG、表示確認用Fixture、[表示・操作契約](behavior.md)を収録します。HTML/CSSのファイル構成・Class名・DOM階層は実装先の内部設計を指定しません。

> **2026-12-01 補足** このパッケージは、収録時点のUIと操作仕様のスナップショットです。共有Application Shell・Loading・Toastの現行仕様と外観は、[実装計画の2026-11-30の追加決定](../../plans/michi-application-shell.md#2026-11-30--application-shell--feedback-の追加決定)と[Michi Application ShellのUI参照](../michi-application-shell/README.md)を参照してください。

## 表示する

このディレクトリを静的HTTP Serverで配信して `index.html` を開いてください。直接ファイルとして開いても見た目は確認できますが、Linkの遷移先は実アプリのURLを表すだけで、この資料には実装されていません。

- [index.html](index.html) — 通常表示（3件）
- [states/loading.html](states/loading.html) — 初回Loading
- [states/empty.html](states/empty.html) — 取得結果0件
- [states/no-eligible.html](states/no-eligible.html) — 旅行中・今後のプラン0件（過去Planはあり）
- [states/error.html](states/error.html) — 取得失敗・再試行Button・通知の外観

## 資料の意味

- [behavior.md](behavior.md)：表示順・最大3件・日付境界・Empty区別・Retry・Navigation・Accessibility
- [fixtures/sample-plans.json](fixtures/sample-plans.json)：代表的な表示確認用プラン5件（実データ・HTTP DTOではない）
- [fixtures/scenarios.json](fixtures/scenarios.json)：基準日、対象Plan、各状態の再現条件
- [fixtures/place-illustrations.json](fixtures/place-illustrations.json)：訪問先からIllustrationを選ぶ表示上の対応
- `styles/shared.css` / `styles/home-journey.css`：共通Styleと当該セクション / Card / Error ToastのStyle
- `assets/*.svg`：Illustration原本
- `licenses/vue3-toastify-MIT.txt`：静的Error ToastのSVGに必要なLicense表記

通常表示の比較基準日は**2026-10-12（日本時間）**で、3件が表示されます。この日付はFixture検証用であり、実利用時の現在日ではありません。

**静的HTMLは状態遷移・HTTP取得・Focus復帰・Retry・Toastの自動消去防止を実装しません。** 状態ごとにHTMLを開いて外観を確認し、Behaviorを参照してください。撮影画像と条件は [screenshots/capture-notes.md](screenshots/capture-notes.md) を参照してください。実装時は behavior.md に沿って状態遷移・操作・Focusを検証してください。

製品上の「旅のつづき」だけを対象としているため、Homeの他領域はこのPackageに含みません。必要な共通HeaderとCardの表現は含みます。Google Fontsが取得できない環境ではFallback Fontとなり、見た目が異なる可能性があります。

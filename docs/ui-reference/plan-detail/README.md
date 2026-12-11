# Michi — 旅行プラン詳細 UI Reference

読み取り専用の旅行プラン本体の静的製品資料。訪問予定・場所・見積/予算・編集フォームは対象外。既存 Shell / Loading / Toast は画面との位置関係を示すための文脈上の見本であり、新たな共通 Part の再実装や全面再調整を要求しない。

## 状態別 Index

| 状態 | HTML |
| --- | --- |
| success | [閲覧](index.html) |
| optional-empty | [閲覧](states/optional-empty.html) |
| upcoming | [閲覧](states/upcoming.html) |
| past | [閲覧](states/past.html) |
| long-content | [閲覧](states/long-content.html) |
| initial-loading | [閲覧](states/initial-loading.html) |
| refreshing | [閲覧](states/refreshing.html) |
| not-found | [閲覧](states/not-found.html) |
| initial-failure | [閲覧](states/initial-failure.html) |
| refresh-failure | [閲覧](states/refresh-failure.html) |
| retrying | [閲覧](states/retrying.html) |
| recovered | [閲覧](states/recovered.html) |
| invalid-data | [閲覧](states/invalid-data.html) |

[表示・操作仕様](behavior.md) / [合成表示 Fixture](fixtures/scenarios.json)。

各 HTML を直接ブラウザで開く。外部 DM Sans / Noto Serif JP はネットワーク依存、未取得時は既定の fallback。Font は同梱しない。Refresh の輪郭は inline SVG とし file:// の CSS mask に依存しない。共通 Header の高さは静的 CSS の近似値で、実製品は実寸に追従する。リンクは実画面に遷移しない fragment、ボタンは操作実装を持たない。Loading / Retry / Recovery は個別の静的例であり、実際の取得・再取得・通知・フォーカス移動・タイマー・復旧は実行しない。失敗後の残存 Toast は明示的な Close まで残る例。初回 Loading は直接アクセスで観測済みとするものではない。

## 検証状態

ソースとの静的照合に基づく候補。13状態の表示条件・相対 CSS 参照・7件の暦日境界を静的に照合済み。実アプリと静的例の実 Browser 比較・独立 Review は実施済み。狭幅の長い連続英数字に関する既存表示制約を表示・操作仕様へ追記した。追記後の最終受入確認は未完了。撮影画像は本資料に含まない。静的 HTML 自体は実操作を行わない。

## 権利

Owner が同一研究 Project の製品 UI 参照として用いる資料。一般への追加再利用・再配布許諾ではない。同梱の第三者ライセンスは [licenses/](licenses/) を参照。Refresh アイコンは Lucide、Spinner は Epic Spinners、通知外観は既存 Toast の静的見本を利用。外部 Font は再配布していない。

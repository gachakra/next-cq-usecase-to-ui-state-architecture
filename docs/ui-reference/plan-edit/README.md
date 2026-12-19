# Michi — 旅行プラン編集 UI Reference

基本情報 Edit / Update の製品 UI 資料。Visit / Place / Budgeting を含めない。既存 Create と Detail の共通 UI は再利用し、この資料の静的 Control は配置を説明するための簡易見本であって共通 Part の再実装仕様ではない。

- [取得成功・初期編集値](index.html)
- [初回取得失敗・空 Form](states/initial-failure.html)
- [表示・操作仕様](behavior.md) / [合成表示 Fixture](fixtures/scenarios.json)

HTML を直接ブラウザで開ける。Shell / Loading / Toast の単独例は省略し、画面固有の利用条件を behavior.md に記録した。削除記号は簡易表示。Link は同一文書内の fragment、Button に保存・再試行処理はない。実際の Form submission / API / Navigation / Focus / IME / 通知は実行しない。Font は外部 DM Sans / Noto Serif JP、未取得時は fallback。Font・第三者画像・アイコンは同梱しない。

## 検証状態

固定実装との静的照合に基づく初版候補。実 Browser 比較・独立 Review・正式 Handoff は未完了。画像は含まない。

## 権利

Owner が同一研究 Project の製品 UI 参照として用いる資料。一般への追加再利用・再配布許諾ではない。

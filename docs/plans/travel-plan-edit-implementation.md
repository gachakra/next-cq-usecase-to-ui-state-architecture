# Travel Plan Edit — 実装計画

## Scope / Source

正式受入済み [Plan Edit UI Reference](../ui-reference/plan-edit/behavior.md) を製品仕様の正本とする。Nu #140 の固定 HEAD `553dfa24a375b30e6f6606c5ddaa823bb63fb87e`、Package tree `b5115bfebf88817678a35ef0f12539af7361aead` の6ファイルを改変せず移送した。原本 README の候補時点の検証状態は履歴として保持し、正式受入は [最終 Review](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/pull/140#pullrequestreview-6424856179) による。

基本情報 Edit / Update のみ。Visit / Place / Budgeting、Dirty / Baseline 判定、未保存離脱確認、Query / Command 共通機構の契約変更、公開 Deployment は対象外。

## 現行 Ne からの接続

- #36 の Find、canonical UUID v7、Query Scope / Outcome、HTTP traceability を維持する。
- `TravelPlanContentForm.fromPlan()`、`isValid()`、`orderDates()`、`toInput()` を活用する。Form の存在や妥当性は取得成功を意味しない。
- Edit の Draft は ID ごとの画面 scope で所有する。未取得時は blank 表示、最初の利用可能な取得値だけを `useQueryWatcher(onDataUpdated)` の独立した Form 初期化に利用。後続 data change は未保存値を上書きしない。別 ID は新しい編集 scope とする。
- Picker / HighlightEditor / LoadingRegion / LoadingContent / BlockingLoadingDialog / Toast を再利用する。Edit には Create のタイトル自動生成を適用しない。
- Form の入力値と DOM 行 identity を同一 Draft 内に保持し、送信値に DOM metadata を含めない。取得した Highlight を編集・削除できるよう初期 key を割り当てる。
- 初回取得失敗では Inline + Toast、Retry は error 時のみ。取得中は本文だけ抑止し、再試行後の Focus は失敗なら Retry、成功ならプラン名へ。保存は取得成功と妥当な Form が条件であり Dirty は条件としない。
- Save は既存 CommandExecution / useCommandWatcher。同期的 submit gate で再入を拒否。成功後は同一 ID の Detail へ移動し、Detail Query の完了までは待たない。Navigation が成立しない場合は Create と同じ有限待機・Navigation のみの回復を候補とし、成功済み Command を再送しない。

## Principal Architect との確認事項 — Update 契約（提案）

1. `TravelPlanUpdateUseCase` と `TravelPlanRepository.update(id, content)` を追加。Create と同じ基本情報 validation を適用し、UseCase は React / HTTP の状態を知らない。既存の `TravelPlanInput` は full Content 用として利用する候補。
2. `PUT /api/travel-plans/[id]` は基本情報全体の置換。Client / Server の独立した Zod Update Schema を設け、ID は URL のみ、6項目の存在を要求する。帰着日・補足説明は required nullable とし、空欄からの保存は `null`、省略は不正とする。Create の description presence 契約は変更しない。
3. 成功時は同じ ID の TravelPlan を返して既存 Mapper / Response Schema を活用し、応答 ID、期間、cause / traceId を検証する。404 / 422 / 503 / unexpected を操作固有の安全な Error へ変換。409 は Server に実際の競合判定契約を導入する場合のみ発生させ、client 内の revision で偽装しない。
4. 既存の固定合成サンプル5件も Edit 対象とする案。固定原本は不変とし、同じ ID の一時的な更新内容を bounded in-memory overlay に保持する。List / Find は同じ更新内容を返し、ready / visitNames を保持し重複表示しない。既存作成済みプランの更新は元 ID / TTL を維持する。固定サンプルの更新領域は既知の5 ID に限定し、既存100件の Create capacity を圧迫しない。TTL・再起動後の動作は Sample Store の技術上の制約として明記する。認証・永続化・公開運用要件を追加する提案ではない。

以上は実装開始時の候補であり、確定済み Transport 契約や既に実装された Server 挙動を記録したものではない。Principal と調整してから Update の契約を確定する。

## Checkpoints / 検証

1. 原本移送と既存コードとの照合。
2. Draft と Form 切り替え・Highlight identity の純粋な契約、Update の Application / HTTP / Store の契約合意と実装。
3. Edit Route / UI を接続し、Detail の編集導線を有効化。直接アクセス・取得失敗 / Retry・日付と description の解除・保存失敗 / 再送・成功後 Detail を実証。
4. Runtime tests / Typecheck / Lint / Build、実 Browser の狭幅と短高、Loading coverage / Focus / 操作抑止、Create / List / Detail 回帰を検証。独立 Review と Owner の Merge 判断は別途行う。

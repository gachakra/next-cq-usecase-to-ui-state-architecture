# Home「旅のつづき」＋Route Groups — 実装計画

> これは製品上の表示・操作要件と変更範囲を示す文書であり、React Component構造、データ取得方式、State管理、Application Layer、HTTP Client、DIの採否を規定するものではない。製品UI参照パッケージは [`docs/ui-reference/home-journey/`](../ui-reference/home-journey/README.md) に収録済み。静的FixtureをProduction Backendの契約とみなさない。

## 目的

- 既存の旅行プラン一覧の動作を維持したまま、Next.js App RouterのRoute Groupsで画面と開発用HTTP EndpointのRouting Entryを整理する。
- Home `/` に「旅のつづき」を追加する。取得した旅行プランから**旅行中・これからの予定を最大3件**表示し、個別の詳細リンクと全一覧への導線を設ける。
- 今回は**この2点を一つのPR**で扱う。既存Plan Listの開発用Previewを壊さない。

## 1. Route Groups

- 画面のRouting Entryを `(pages)`、開発用HTTP Endpointを `(endpoints)` に分類する。
- Home `/`、Plan List `/travel-plans`、Preview API `/api/dev/travel-plans` の**URLを変更しない**。Route GroupはURL Segmentを増やさない。
- 開発環境の `/travel-plans` は `preview` 未指定時に通常一覧を表示する。Home の一覧リンクから遷移できるようにし、有効な明示指定と無効・重複指定時の 404、本番の 404 は維持する。
- 共通 `src/app/layout.tsx` を維持し、各Pageの表示・Metadata・Styles・LinkとEndpointのdevelopment guardの動作を変えない。
- 変更に伴うimport path・TypeScript型依存・他のNext.js special fileとの関係を確認する。Route Group化だけでRuntimeやDependency Boundaryが保証されるとは扱わない。
- Page / Endpoint以外のfeature moduleの置き場所は、実際の所有責務から選択する。

```text
src/app/
├── layout.tsx
├── (pages)/
│   ├── page.tsx                       # /
│   └── travel-plans/page.tsx          # /travel-plans
└── (endpoints)/
    └── api/dev/travel-plans/route.ts  # /api/dev/travel-plans
```

**上記はRouting Entryの意図を示す例であり、その他のComponent / module配置は実装側で決定する。**

## 2. Home「旅のつづき」— 製品動作

- Homeに「旅のつづき」セクションを設置する。表示用のPlan Cardはタイトル、日程、ステータス、目的地域、装飾画像、詳細へのLinkを持つ。既存Plan Listと視覚・操作上の一貫性を保つ。
- 「日本時間の今日」を基準に、終了済みの旅行（`endDate < today`）はHomeのプレビューから除く。
- 旅行中（`startDate <= today <= endDate`）を**終了日が近い順**、次に出発前（`startDate > today`）を**一覧取得結果の順序を維持して**表示し、**合計最大3件**とする。出発前プランをClientで開始日順に並べ替えない。
- 旅行中で終了日が同じ場合も、取得元の順序を保持する。Plan List全件表示とは異なるHome固有のPreview選別である。
- 初回Loading、取得失敗、全Planが0件、Planはあるがプレビュー対象が0件、対象あり、Retry・復旧を区別する。「すべてのプランを見る」から `/travel-plans` へ移動できる。
- Homeのプレビュー取得が失敗しても、Header等、無関係の画面導線を不必要に操作不能にしない。
- リンクとボタンを用途で区別し、Keyboard、Focus、Responsive、Accessibility、SSR/Hydrationでの日付不一致を確認する。
- 詳細画面 `/travel-plans/[id]` など未実装の遷移先が存在するかは明示して扱う。未実装画面を今回の完成対象へ拡張しない。

## 3. 開発プレビューとデータ境界

- 現在の開発用一覧Endpointと表示Fixtureは**開発・UI検証専用**であり、実BackendやProduction HTTP DTOではない。Homeの挙動検証でもこの境界を守る。
- 本番で開発用Endpointやサンプルプランが公開されないことを維持する。実Backendへの接続・保存形式・認証を創作しない。
- HomeとPlan Listで同じ一覧データを扱う場合の取得単位、Cache、再取得、SSR/Client実行、非同期Stateの所有、Component再利用を、現在のNext.jsコードと要件から判断する。
- Preview用Scenario（normal / empty / error / refresh-error）が新しいHomeの表示試験に適しているか確認する。必要な変更は検証目的を明示し、Plan Listの既存試験を維持する。
- 表示用Fixtureからは「日本時間の今日」に応じて対象件数が変化する。テストでは時刻を固定・制御し、再現可能にする。
- 開発環境の Home は `/?preview=empty` で全件 0 件、`/?preview=error` で初回の失敗と再試行後の回復を確認できる。対象プランあり・なしの再現日は参照の [scenarios.json](../ui-reference/home-journey/fixtures/scenarios.json) を使用する。本番の Home はプランを利用できない旨を表示する。

## 4. 今回対象外

- **「新しい旅をはじめる」**（地域入力・候補検索・地域選択・Createへの引継ぎ）。
- Create / Edit / Detailの実機能や保存・更新Command、実Backend APIの新規契約。
- UseCase / HTTP Clientの本格的な分離。これらは既存の [Plan List後続課題](plan-list-follow-ups.md) に記録済みで、もう1機能程度追加した後に独立して評価する。
- 根拠のない汎用Framework、機能外の全体Refactoring。

## 5. UI Referenceの受入と実装の順序

- Home「旅のつづき」と共通Header / Card等の**受入済み製品UI Reference**は [`docs/ui-reference/home-journey/`](../ui-reference/home-journey/README.md) を使用する。通常/Loading/Empty/対象なし/ErrorのHTML、CSS、画像、Fixture、Desktop/Mobile Screenshotと撮影条件、[behavior.md](../ui-reference/home-journey/behavior.md) が収録されている。
- 受け取るのは製品の表示・操作に必要な資料に限る。参照元の内部実装、Architecture Specification、開発過程、Agent議論や独立比較計画は含めない。
- 参照パッケージはHome全体の別セクションではなく、**「旅のつづき」の表示を再現する範囲**に絞られている。Homeへの実装後は提供されたReference・Screenshotに対する画面照合を行い、未実装領域を創作しない。
- Packageの静的HTML/CSSは製品の表示参照であって、ReactのComponent Boundaryやデータ取得方式を指定しない。

## 6. Verification

- 既存Plan Listのnormal / empty / error / refresh-error、Loading / Spinner / Toast / Focus / Abort、開発・本番のURL guardを回帰確認。
- Route Groups後も `/`、`/travel-plans`、`/api/dev/travel-plans` のURLと動作が変わらないことを確認。
- Homeの対象判定（日付境界、旅行中・出発前・終了済み）、並び順・最大3件、0件、取得失敗、Retry・回復をテストする。
- 適用可能なLint / Typecheck / Test / Build / Browser操作を実施し、実施結果と未確認事項を区別する。
- 最初の正式Reviewに出す段階でReady for reviewへ変更する。Review後もユーザー判断なくMergeしない。

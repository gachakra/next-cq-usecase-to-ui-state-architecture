# Plan List: 次回以降のArchitecture・検証課題

## 位置づけ

PR #8（旅行プラン一覧の開発用UI / HTTPプレビュー）を起点として判明した、**次回以降に扱う課題**を記録する。

- PR #8の現在の機能要件に対する追加のマージ条件ではない。
- ここに記載した候補のうち、確定したユーザー方針と未決の設計案を区別する。
- 実装前に最新コード、必要なBackend契約、Next.jsのServer / Client実行境界を改めて確認する。
- 開発用FixtureとPreview Endpointは、本番のHTTP DTO / Data Source / Domain契約として確定しない。

## 1. Route GroupsでPageとEndpointの入口を整理する

**方針：採用（次回実装）。**

現状の `src/app/travel-plans/` と `src/app/api/dev/travel-plans/` は、URLを基準とするApp Routerの兄弟ディレクトリである。

Route Groupsを用いて、Pageのルートを `(pages)`、HTTP Endpointのルートを `(endpoints)` に整理する。

```text
src/app/
├── layout.tsx
├── (pages)/
│   └── travel-plans/
│       └── page.tsx
└── (endpoints)/
    └── api/
        └── dev/
            └── travel-plans/
                └── route.ts
```

- `/travel-plans` と `/api/dev/travel-plans` の公開URLは変更しない。
- Root Layoutの適用、CSS、相対Import、URL衝突、開発プレビュー / 本番404の挙動を確認する。
- Route GroupはRouting / Layoutの整理であり、APIとUIの依存方向を自動的に制限するものではない。

## 2. HTTP ResponseとClient表示モデルの所有境界

**状況：改善課題。具体的な分離方法は未決。**

現在、開発用 `src/app/api/dev/travel-plans/route.ts` が `src/app/travel-plans/plan-list.tsx` 内の `PlanListItem` を `import type` している。

- Type-onlyなのでRuntime依存が生じるわけではない。
- ただしHTTP Responseの形がClient Componentの型定義に依存しているため、実際のBackend契約を導入する前に責務を見直す。
- HTTPのDTO、外部Responseの検証、表示用Projectionの責務を実際の用途に応じて整理する。表示用ModelとTransport DTOを同じものと仮定しない。
- 現段階で汎用API Client、Repository、Mapper等の導入を機械的に必須化しない。

## 3. HTTP / Retry / Abort / State遷移の自動テスト

**状況：強化課題。**

現在のPR #8では、Chromeによる実HTTP通信やUIの動作確認を実施したが、継続的に再現する自動テストは主として表紙選択ロジックに限られる。

次回、実装範囲に合わせて以下を自動検証する。

- 開発用Endpointの200 / 400 / 503、Scenarioと試行番号の検証、重複Query Parameterの拒否。
- 初回失敗からのRetry、更新時の連続失敗と復旧、Abort時に古いResultを反映しないこと。
- Loading Overlay、既存Card保持、失敗後の表示、Toast通知、必要なFocus復帰。
- 本番ビルドでPreview UI / Endpointが利用できず、Fixtureを公開しないこと。

新たなテスト基盤の導入は必要性・維持コストを確認して判断する。

## 4. Place IllustrationとPlan Coverの責務、およびServer応答

**方針：実データ接続ではServerが表示用画像情報を決定してAPIで渡す方向。契約詳細は未決。**

現在の `plan-covers.ts` は、訪問先名から画像ファイル名を引く対応表と、Plan内で最初に画像が割り当てられた訪問先を表紙に選ぶルールをClient側へ保持する。これは開発用UI Fixtureに基づく実装であり、本番のデータ契約ではない。

実際のアプリでは次の責務を区別する。

1. **Place → Illustrationの対応**：どのPlaceにどの画像識別子・Assetを割り当てるか。Server所有のデータまたは設定として扱う方向。名称文字列照合ではなく安定したPlace IDを検討する。
2. **Plan → Coverの選択**：どの訪問先の画像をPlanの表紙に採用するか（現在は訪問先順、割当がなければFallback）。Serverでの一覧表示用Projectionとして計算し、必要な画像情報を返す方向。
3. **Clientの表示**：API応答の `coverAssetId` や `coverImageUrl` 等を用いて描画する。全Placeの対応表や表紙選択ロジックをClientへ複製することは原則避ける。

APIの具体的なField名・URL形式、画像Assetの配置（DB、Server設定、Media管理）、Fallbackの責務は実Backendの契約を設計する段階で決定する。画像の選択ルールが必ずDBに保存されるという意味ではない。

`place-illustrations.json` および `plan-covers.ts` は現状Preview用。現時点でClient専用の恒久仕様、Domain invariant、あるいは本番APIの契約であるとは扱わない。

## 5. UseCaseとHTTP通信の責務分離

**方針：UseCaseというApplication Operationの明示的な責務境界を、HTTP Clientの分離より重要な検証対象とする。実装時期は、現状からもう1つ程度の機能を追加した後。現PR #8では実装しない。**

現在の `plan-list-preview.tsx` には取得Scenario・試行回数と `fetch()`、Response処理が含まれ、`plan-list.tsx` には非同期取得のLifecycle、UI State、Focus、Toastと描画が含まれている。

後続の機能追加後、実際の複数Operationを見ながら、**Application OperationをReact Component / Hookから独立したUseCaseとして明示する**ことを優先して検討する。UseCaseの価値は行数・処理の複雑さ・再利用箇所の数ではなく、操作の意味・所有者・変更理由をUIから分離できることにある。単に取得を委譲する小さなUseCaseも有意義になり得る。

- **UseCaseの境界：** 「プラン一覧を取得する」等のApplication Operationを命名・公開し、ReactのUI描画、Focus、Toast、Requestの表示Stateと分ける。実装形態はClassでも関数でもよく、実際の依存・Test・Call Siteで判断する。
- **HTTP処理の境界：** HTTPの接続先・認証・Request/Responseの技術処理をUseCaseから更に分離するかは独立して判断する。最小構成ではUseCase内で直接 `fetch()` してもよい。専用API Clientや共通HttpClientを先に必須化しない。
- **DIの検証：** ServerとBrowserでbase URL、認証、Cache等が異なるなら、UseCaseへ環境に応じたHTTP Clientを注入する構成が候補。UseCase内部の `typeof window` 判定や環境分岐を増やす代わりにComposition境界で接続先を選べる。
- **Server / Clientでの実行：** 初回Server取得とBrowserからの再取得に同じApplication Operationを使う案、`router.refresh()` 等でServer側取得を再実行する案を、実際のLoading・Error・Refresh・Cache・認証要件と併せて比較する。どちらかの構成をこの文書で決めない。
- **Transport Contract：** 本番Backendを導入する場合はResponseのRuntime検証とUI表示モデルの境界を別途検討する（上記§2）。Fixtureのshapeを本番API仕様とみなさない。
- **導入範囲：** UseCaseの責務分離を検証することと、独自の非同期状態管理Framework、汎用Repository、DI Container等を導入することは別の判断。まず意味のある最小構成で比較する。

**着手のタイミング：** 現在のPlan Listの次に、もう1つ程度の具体的な機能を追加し、必要なApplication Operationが増えた段階で、UseCaseの責務とHTTP Clientの分離範囲を検討する。機能の追加前に大規模なArchitecture改修を始める指示ではない。

## 次回作業での確認

- User要望に沿ってRoutingの見通しを改善しつつ、公開URLを保つ。
- 本番のClient / Server境界とData Sourceの選択を、実要件に合わせて検討する。
- 現在のPreviewシナリオとUI挙動を維持する。
- 上記の課題を一つの巨大Refactoringへまとめることは必須としない。意味のある変更単位で実装・レビューする。

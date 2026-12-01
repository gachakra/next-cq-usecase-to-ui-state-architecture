# Travel Plans: Plan List / Home 後続Architecture・検証課題

> **2026-11-23の現行状態と後続実装候補:** PR #11、#13、#14はいずれもMerge済み。`TravelPlanListUseCase` Class、`useQueryExecution`、Request/Abort/Completion、Development Composition、Preview Repository、共通LoadingはPR #14までに実装された。以下の`5～`7`等にある「未実装」「現状は旧Reader/Loader」等の記述は**当時の検討・Beforeの記録**であり、現在のmainを説明するものではない。
>
> **PR #15 の移行範囲** — TravelPlan の Context 移行、HTTP Repository、サーバー Fixture、`?test=` の Proxy と Fake、旧 Scenario と HTTP Attempt の廃止、命名統一を実装した。実 Backend、Cache、Cover の本番契約は後続の検討事項。 [移行計画](travel-plan-context-repository-test-routing.md)、[設計変遷と検証結果](../architecture-evolution/travel-plan-context-and-test-routing.md)

## 位置づけ

PR #8（Plan Listの開発用UI / HTTP Preview）を起点とし、PR #11（Home「旅のつづき」＋Route Groups）の実装レビューで具体化した、**後続のArchitecture・検証課題**を記録する。PR #11は2026-11-21時点では未Merge。

- PR #8・#11の限定された開発用Preview実装に対する追加のMerge条件ではない。
- ここに記載した候補のうち、確定したユーザー方針と未決の設計案を区別する。
- 実装前に最新コード、必要なBackend契約、Next.jsのServer / Client実行境界を改めて確認する。
- 開発用FixtureとPreview Endpointは、本番のHTTP DTO / Data Source / Domain契約として確定しない。

## 1. Route GroupsでPageとEndpointの入口を整理する

**状況：PR #11で実装・レビュー済み（未Merge）。追加のArchitecture課題ではない。**

`src/app/(pages)/page.tsx`、`src/app/(pages)/travel-plans/page.tsx`、`src/app/(endpoints)/api/dev/travel-plans/route.ts` にRouting Entryを整理した。`/`、`/travel-plans`、`/api/dev/travel-plans` のURLと本番Guardは維持している。

Route GroupはRouting Entryの整理であり、Domain / Feature / Data Accessの依存Boundaryを自動的に形成しない。今後もFeature moduleの所有責務はRoute Group名とは独立して判断する。

## 2. HTTP ResponseとClient表示モデルの所有境界

**状況：改善課題。具体的な分離方法は未決。実Backend接続前に評価する。**

PR #11では、開発用 `src/app/(endpoints)/api/dev/travel-plans/route.ts` が `src/features/travel-plans/TravelPlanSummary.ts` の表示用Shapeを `import type` し、Client側 `usePlanPreviewLoader.ts` は `response.json()` をRuntime検証なしに同型へ代入している。

- Client Component内に型を置く状態は解消したが、**表示用ModelとHTTP ResponseのShapeを共有する設計上の問いは残る**。Type-onlyのImportはRuntime依存を生まないが、通信契約の検証にもならない。
- 現在のEndpointとFixtureは開発用なので、この段階でProduction DTOや認証・Repositoryを創作しない。
- 実Backendを導入する際は、Transport DTOの所有、Runtime検証、表示用Projectionへの変換・Errorの扱いを明確にする。
- 汎用API Client・Repository・Mapperの先行導入を必須としない。実際のBoundaryと変更理由から最小の構成を選ぶ。

## 3. HTTP / Retry / Abort / State遷移の自動テスト

**状況：強化課題。PR #11で日付選別・表紙選択の単体テストを追加し、非同期UI遷移の自動化は引き続き検討。**

PR #11の独立Reviewerは実Browser・HTTPでHome/Plan ListのLoading、Error/Retry、Abort、Focus、SSR/Hydration、Responsiveおよび本番Guardを確認した。一方、継続的な自動テストの中心は現在も表示選別等の純粋な処理であり、非同期Lifecycle全体を自動で回帰検証するものではない。

後続の変更範囲に応じて、以下の自動検証を検討する。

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

**方針：Application Operationの明示的な責務境界を、HTTP Clientの分離より優先して検討する。PR #11のHome追加により、当初設定した「もう1機能程度追加した後」という評価開始の条件を満たした。具体的な方式・実装時期は未決。**

現在は `usePlanPreviewLoader.ts` が `useRef`・`useCallback` と `fetch()`、Scenario/試行回数を所有し、`HomeJourney.tsx` と `plan-list.tsx` がそれぞれRequestのLifecycle、UI State、Focus、Toast、描画を所有する。開発用Previewでは機能しているが、取得Operationの意味はReact Hookから独立した形ではまだ表現されていない。

後続の機能追加後、実際の複数Operationを見ながら、**Application OperationをReact Component / Hookから独立したUseCaseとして明示する**ことを優先して検討する。UseCaseの価値は行数・処理の複雑さ・再利用箇所の数ではなく、操作の意味・所有者・変更理由をUIから分離できることにある。単に取得を委譲する小さなUseCaseも有意義になり得る。

- **UseCaseの境界：** 「プラン一覧を取得する」等のApplication Operationを命名・公開し、ReactのUI描画、Focus、Toast、Requestの表示Stateと分ける。実装形態はClassでも関数でもよく、実際の依存・Test・Call Siteで判断する。
- **HTTP処理の境界：** HTTPの接続先・認証・Request/Responseの技術処理をUseCaseから更に分離するかは独立して判断する。最小構成ではUseCase内で直接 `fetch()` してもよい。専用API Clientや共通HttpClientを先に必須化しない。
- **DIの検証：** ServerとBrowserでbase URL、認証、Cache等が異なるなら、UseCaseへ環境に応じたHTTP Clientを注入する構成が候補。UseCase内部の `typeof window` 判定や環境分岐を増やす代わりにComposition境界で接続先を選べる。
- **Server / Clientでの実行：** 初回Server取得とBrowserからの再取得に同じApplication Operationを使う案、`router.refresh()` 等でServer側取得を再実行する案を、実際のLoading・Error・Refresh・Cache・認証要件と併せて比較する。どちらかの構成をこの文書で決めない。
- **Transport Contract：** 本番Backendを導入する場合はResponseのRuntime検証とUI表示モデルの境界を別途検討する（上記§2）。Fixtureのshapeを本番API仕様とみなさない。
- **導入範囲：** UseCaseの責務分離を検証することと、独自の非同期状態管理Framework、汎用Repository、DI Container等を導入することは別の判断。まず意味のある最小構成で比較する。

**着手のタイミング：** Plan Listに続きHomeの取得・選別・Retryが追加された今、**現行2画面を材料とする設計比較に着手できる**。ただしPR #11へ遡及して抽象化を強制せず、後続の実データ接続・機能拡張の前に、現実のOperation・Data Source・UI要件に即した最小の案を比較する。

## 6. UI State / Server・Client取得 / Cacheの責務を比較する

**状況：PR #11のArchitectureレビューで明確化した後続検討。採用方式は未決。**

- **現状の良い分離：** `HomeJourneyState` は判別可能な状態としてまとまり、Loading等は派生値で表現される。`selectHomeJourneyPlans()` / `japanCalendarDate()` はReact非依存の処理で、選別条件を単体テストできる。`PlanCard` はHomeとPlan Listで利用し、見出し階層は画面に応じて指定する。
- **画面ごとの非同期Lifecycle：** `HomeJourney` と `PlanList` は一覧取得をそれぞれ開始し、個別にLoading / Error / Retry、Abort、Toast、Focusを扱う。表示体験もHomeの局所LoadingとPlan ListのOverlayで異なる。**両者を同じ汎用Hookへ無理に統一しない**。操作そのものと各画面のUI reactionを分けて比較する。
- **初回取得の所有：** 現在はServer PageがPreviewの条件を決め、ClientがHydration後に一覧を取得する。実データ接続時はServer Componentで初回取得する案、Clientで取得する案、Serverで取得しClientへ渡して再取得する案等について、Streaming / Loading / Error / Retry / 認証 / SEO / Hydration / Date Boundaryを比較する。`Suspense`等の導入を前提としない。
- **Cacheと同期：** 現状はHomeとPlan Listで取得済みデータを共有しない。画面間での再利用、更新後の整合、再検証、Background Refetch等が必要になった段階で、Next.jsの標準的なCache / Refresh機構やClient Query Libraryを含め比較する。今の小規模Previewだけを理由に汎用State/Query Frameworkを導入しない。
- **日付の一貫性：** 「今日」はJSTの暦日で、現在のHomeでは取得完了時点の値を使う。将来Serverで選別する場合はServer/Browser間の時刻境界、Cacheの寿命、日付またぎの更新条件を明示する。

**評価方法：** 現行実装維持案、最小のReact非依存Application Operation抽出案、Server取得中心案、必要な場合のみClient Query管理案を、具体的なCall Site・責務・検証コスト・ユーザー体験で比較する。最初から単一の方式を正解としない。

## 7. Home / Plan ListのRequest Lifecycle重複を評価する

**状況：PR #11の実装コードで具体的に確認した改善候補。共通化する範囲・方式は未決。現PRの追加Merge条件ではない。**

`src/features/travel-plans/HomeJourney.tsx` と `src/features/travel-plans/plan-list.tsx` の各 `load()` には、`AbortController` 作成と `requestRef` 保持、`loadPlans(signal)` の呼び出し、Abort済み結果をStateへ反映しない判定、成功/失敗の分岐、`finally` でのRequest解放、Unmount時のAbortが重複している。この部分は画面表示とは独立して同じ非同期Lifecycleを維持するため、修正漏れ・競合時の挙動差を生みやすい。

一方、`usePlanPreviewLoader.ts` は**既に両画面が共有**しており、Preview HTTP呼出し、Scenarioと試行回数の処理が二重実装されているわけではない。今回の重複の中心はその外側の **Request実行・取消・Completion処理** である。

### 重複と画面固有の責務を分ける

- **共通化候補：** 実行中RequestのIdentity、AbortControllerの生成・保持、二重開始のGuard、Unmount時のCleanup、成功/失敗の通知、終了時に現行Requestだけを解放する処理、Abort済みCompletionをUIへ反映しない契約。
- **画面側に残す候補：** Home固有の初回Loading / Error後Retryと最大3件選別、Plan List固有の手動Refresh / 既存Card保持 / 全画面Overlay、両者のToast・Focus・Navigation・表示文言。`retrying` と `loading` の意味も、単一のBooleanへ機械的に畳み込まない。
- **別問題として扱う：** Application OperationをReactから独立させる§5、Server/Clientの取得方式やCacheの§6、実HTTP DTO/Runtime検証の§2。Request Lifecycleを共通化しても、それだけでUseCase・Data Access Boundary・Query Cacheを解決したことにはならない。

### 比較する実装案

1. **現状維持：** 画面固有の流れが明快な利点を維持する。ただし同じAbort/Completion処理を二重保守するコストと、将来の修正漏れを評価する。
2. **限定的な共通Request Hook（仮称 `usePlanListRequest`）：** Requestの起動、Abort、現行Request判定とCompletion通知だけを切り出し、画面ごとのStateとUI reactionは保持する。共通部へ大量のCallback引数や画面固有フラグが流入するなら抽出範囲を見直す。
3. **取得Stateまで共有する小さなHook：** `data/error/pending` 等が双方に同じ意味を持つ場合に限り検討する。初回LoadingとRefresh、既存Resultの保持、失敗時のData、Abort後のState、重複要求・Completionの順序を明示し、HomeとListの意味を対称性のために変えない。
4. **別の取得方式を採る：** §5/§6の評価でServer初回取得やClient Query管理等を選ぶ場合、短命な独自Hookの追加が不要になる可能性も含めて判断する。

**検証条件：** Initial Load、Home Retry、Plan List Refresh、複数回のError/Recovery、Unmount / NavigationによるAbort、古いCompletionの不反映、Toast/Focus、表示中Dataの保持、Strict ModeでのEffect Setup/Cleanup、PreviewのAttempt計数を現行動作から変えない。新しいHookが「表示Stateの一元管理」を名乗るだけで画面のStateを別途二重保持させないことも確認する。

**判断：** 重複は具体的な改善余地だが、Hook名・共有State・汎用性を先に確定しない。次の設計検討では、最小の差分で重複を解消する案と既存維持案を、複雑さ・Testability・UI Semantics・将来のOperation境界で比較する。

## 次回作業での確認

- PR #11で整えたRoute Groups、Card/Headerの実際の再利用、Previewの既存動作は維持する。
- まず§7の重複Request Lifecycleの抽出可能性を具体的に評価し、§5のApplication Operation境界・§6のServer / Client / UI Stateの所有との関係を整理する。
- 実Backend接続前に§2のTransport / 表示用Projectionの契約を明確にする。
- 非同期Lifecycleの回帰を繰り返すなら§3の自動テストを追加し、実Browserでの独立検証結果と区別して記録する。
- 以上は未決の後続課題であり、PR #11のMerge要件へ自動的に追加しない。一つの巨大Refactoringへまとめず、意味のあるVertical Slice / 変更単位で検証する。

## 8. Form Dirty / Save / Leave Confirmation（2026-11-27）

**状況：Planned。** [Application Shell / Branding / UI Feedback](michi-application-shell.md) の実装範囲外。Create / Edit / Save の具体的な実装に合わせて検討し、現行の読み取り画面へ先行実装しない。

- 初期値・取得済み編集元・保存成功後の確定値を編集 baseline として区別し、current Form との差から未保存変更を判定する。値を元に戻した場合、collection / optional 値 / 順序 / 正規化の扱いも含めて実際の Form で検証する。
- **保存時の dirty 判定**：変更のない Edit の保存可否と要求抑止を検討し、Create の成立条件、入力 validation、取得状態、保存中の操作可否とは区別する。保存ボタンと実行入口で意味を整合させる。具体的な方式は未決。
- 保存成功後の baseline 更新・意図した遷移、保存失敗時の入力保持、再取得時の編集中入力と確定値の整合を検討する。
- dirty の未保存 Form から Header navigation、Cancel、ブラウザ Back 等で離脱する場合の確認 Modal と、継続 / 破棄を設計する。clean なら不要な確認を出さない。reload / tab close の native browser 制約も確認する。
- 保存中は Header を含む全画面の操作を Loading で抑止し、追加確認 Modal を重ねない。送信済み mutation の取り消しとは区別し、保存成功後の意図した遷移が dirty guard で阻害されないようにする。
- React / Next.js の実際の Form、routing、mutation lifecycle を基に比較し、汎用 Form framework / navigation guard を先に必須化しない。

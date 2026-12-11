# Travel Plan Query Execution — 設計変遷

> PR #14 の初回実装と追加の境界整理の記録。Before は PR #13 で確定した構成、After はこの PR で実装した構成を示す。

## 1. これまでに起きたこと

| 段階 | 実装・観測したこと | 状態・根拠 |
| --- | --- | --- |
| [PR #11](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/11) | Home「旅のつづき」とPlan Listに、それぞれ取得・中断・State更新を伴うClient-side UIが存在。取得元は共有していても非同期Request管理が重複していた | 既存実装。Merge Commit [`e6ff6a7`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e6ff6a7280a97c0226a1e0a407fe6c6865ec87de) |
| [PR #13](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13) | React非依存の `travelPlanListRead` と、`createTravelPlanListRequest` / `useTravelPlanListRequest` に取得の管理を分離。HomeとListの二重Stateを解消 | **実装・レビュー済み／Merge済み**。HEAD `9723925`、Merge Commit [`e4dbc9d`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e4dbc9dab1a082053cc902bf5b74730c3f72740d) |
| 本 PR（初回） | 一覧取得の UseCase と `QueryExecution` を導入し、Home と Plan List の Loading を共通化。 | [`a487d29`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a487d2919018a298e3071fe2ecafe513515201eb) · [初回独立レビュー](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14#pullrequestreview-6014683822) |
| 本 PR（追加） | 一覧取得の Repository 契約を設け、Scenario、HTTP、Attempt、インスタンス構成を開発用領域に分離した。 | [`183f991`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/183f991b5abd4b274bf9d10ede3bfeec1040acab) |

PR #13の方式は、二画面に分散した非同期処理を小さく整理する有効な第一段階だった。今回の変更理由は、その成果を否定することではなく、次の残課題が具体的になったためである。

1. `Reader` / `Loader` / `Request` が隣接し、名前だけではApplication Operation・依存構成・Execution Stateの所有者を追いにくい。
2. `initialSnapshot`、`startTravelPlanListRefresh`、`createTravelPlanListRequest`、React Hook間に状態遷移の処理が分散し、状態の意味を把握する際に複数ファイルを行き来する。
3. 非同期Application Operationの結果を複数UIで扱うと、初回Loading・再取得・Failure・Abort・再試行・UI Reactionを統一した語彙で表す価値がある。
4. Homeの局所LoadingとPlan Listの全画面Modal Overlayは、同じ一覧取得でUXが異なり、Header操作やAccessibilityの設計も一致していない。

## 2. Before: PR #13で確定した実装

以下はPR #13 HEAD `9723925`での**実装済み構成**。参照: [当時の設計比較図](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7064167781)。

```mermaid
flowchart TB
  subgraph UI[UI]
    Home[HomeJourney]
    Preview[PlanListPreview]
    List[PlanList]
  end
  subgraph Composition[Preview / Application composition]
    Loader[usePlanPreviewLoader]
    Read[travelPlanListRead]
    Reader[createPlanListPreviewReader]
  end
  subgraph Execution[Request / React state]
    Hook[useTravelPlanListRequest]
    Request[createTravelPlanListRequest]
  end
  Endpoint[Development HTTP endpoint]
  Home --> Loader
  Home --> Hook
  Preview --> Loader
  Preview -->|passes readPlans| List
  List --> Hook
  Loader -->|composes| Read
  Loader -->|constructs| Reader
  Hook -->|creates| Request
  Request -.->|invokes supplied function| Read
  Read -.->|invokes injected reader| Reader
  Reader --> Endpoint
```

- Requestの重複開始・Abort・後着Completion抑止は `createTravelPlanListRequest` が担当し、ReactへのState反映は `useTravelPlanListRequest` が担当する。
- PR #13の専用Stateは `unavailable / loading / refreshing / loaded / failed`。 `unavailable`は主にHomeのPreview取得元が利用できない場合を表す。
- HomeのRetry、JST基準での選別・最大3件、Plan ListのRefreshとOverlay、両画面のToast・Focusは画面の責務。
- Preview取得側はHTTPとScenario、`completedAttempts`を管理。HTTP成功とHTTP Errorは計数するが、AbortやNetwork Failureでは計数しない。

## 3. After — PR #14 の実装

実線はモジュールの参照・描画・構成、破線は注入したインスタンスを通る実行時の呼び出しを示す。

```mermaid
flowchart TB
  subgraph Routes["Next.js Server の入口"]
    HomePage["HomePage"]
    TravelPlansPage["TravelPlansPage"]
    Endpoint["GET /api/dev/travel-plans"]
  end
  subgraph DevComposition["Development Composition（Client）"]
    HomePreview["HomeJourneyPreview"]
    ListPreview["PlanListPreview"]
    Compose["useTravelPlanListPreviewUseCase"]
  end
  subgraph Preview["Development Preview"]
    Scenario["planListPreviewScenario"]
    Adapter["createPlanListPreviewRepository（Client HTTP）"]
    Fixture["一覧表示用 Fixture"]
  end
  subgraph Application["一覧取得の Application"]
    UseCase["TravelPlanListUseCase"]
    Port["TravelPlanRepository"]
  end
  subgraph UI["通常の UI と取得状態"]
    Header["MichiHeader"]
    Home["HomeJourney"]
    List["PlanList"]
    Hook["useQueryExecution"]
    Result["QueryExecution&lt;Data&gt;"]
    Loading["TravelPlanLoadingRegion"]
    Indicator["TravelPlanLoadingIndicator"]
  end

  HomePage --> Header
  HomePage -->|本番の利用不可表示| Home
  HomePage -->|開発時のみ Scenario を渡す| HomePreview
  TravelPlansPage -->|開発 Guard の後で Scenario と URL を渡す| ListPreview
  HomePage --> Scenario
  TravelPlansPage --> Scenario
  Endpoint --> Scenario
  HomePreview --> Compose
  ListPreview --> Compose
  Compose --> UseCase
  Compose --> Adapter
  Adapter -->|Read 契約を実装| Port
  UseCase -->|Read 契約に依存| Port
  HomePreview --> Hook
  HomePreview -->|取得状態を渡す| Home
  ListPreview -->|Client 内で UseCase と URL を渡す| List
  List --> Header
  List --> Hook
  Hook --> Result
  Home -->|isPending| Loading
  List -->|isPending| Loading
  Loading --> Indicator
  Hook -.->|execute と Signal| UseCase
  UseCase -.->|list と Signal| Adapter
  Adapter -->|HTTP と Attempt| Endpoint
  Endpoint -->|Server で読み込み・要約へ変換| Fixture
```

### Application と Development Preview

- `TravelPlanListUseCase` は独立したモジュールで `TravelPlanRepository.list(signal?)` に取得を委譲する。UseCase の `execute(options?)` で取得前後の中断を確認する。Read 契約は既存の `TravelPlanSummary` を一覧用の暫定的な投影として返す。本番の HTTP DTO や Fixture の形式は取得先ごとの契約となる。
- Next.js のページが URL の Scenario を検証し、開発用の Client entry へシリアライズ可能な Scenario や URL を渡す。`useTravelPlanListPreviewUseCase` が Client 内で Repository と UseCase を組み立て、同じ Scenario の再描画では両方を再利用する。Scenario が変わると新しい Repository と UseCase に切り替わり、古い実行を中断する。通常の Home と Plan List は取得状態か Query Operation を受け取る。
- Preview Repository が Client 側の `fetch` と Attempt を所有する。HTTP エラーと JSON 取得成功を計数し、中断・通信失敗・JSON 解析失敗では同じ Attempt を使う。Next.js の GET は Server 側で入力検証と Fixture の変換を行う。Home の本番利用不可と、Plan List Preview ページ／API の本番 404 はルート境界で維持する。

### QueryExecution と UI の反応

- `useQueryExecution` は画面ごとに 1 インスタンス作られ、取得結果と進行中のリクエストを所有する。初回は Pending で、再取得中は直前の Data または Error を保持しながら Success/Error フラグを下げる。成功したら今回の Data と完了時刻を保存し、失敗したら Data と時刻を消す。同じ Error はそのまま返し、Error 以外の例外は `cause` を持つ Error に包む。
- `completedAt` は Data に対応する時刻で、Home が JST の基準日を決めるために使う。`failureId` は受理した失敗ごとの読み取り専用の Symbol で、Home と Plan List がコミット後の Toast を発行するために使う。Home は表示中の通知を重複させず、Plan List は失敗ごとに通知を追加する。
- Cleanup は進行中のリクエストを中断する。Scope とリクエストの識別子を確認し、通信が Signal を無視しても古い結果を画面に反映しない。Strict Mode の最初の setup が通信前に取り消された場合は、その setup から取得を開始しない。サーバー側の処理まで止まるかどうかは取得先に依存する。
- Home と Plan List の Effects は Retry／Refresh 後の Focus 復帰、失敗通知、通知を閉じるボタンへの Focus を目的として命名した。

### 比較した代替案

| 案 | 判断 |
| --- | --- |
| PR #13 の専用関数と Request 管理を維持 | 2 画面で再利用できる小さな起点だった。今回は UseCase の呼び出し契約を明示し、状態の生成・遷移と Lifecycle を一箇所で追える構成にした。 |
| UseCase と Preview の構成を同じモジュールに置く | 初回実装では一覧 Operation を明示できた。今回は Application を Read 契約に向け、Scenario と通信を知るコードを Development Composition と Preview Repository に移した。 |
| `useMemo` で UseCase と Preview を生成 | Scenario が同じ間の再計算を省けるが、キャッシュはインスタンスの寿命を保証しない。Attempt と同じ寿命を持つ構成には State を使う。 |
| Toast を `isError` と `error` だけで監視 | 同一 Error の連続失敗で Pending の描画がバッチ処理により省略された場合、監視する値が変わらない。失敗単位の `failureId` を既存 Snapshot に含める。 |
| Suspense／サーバー初回取得／キャッシュの導入 | この Preview の手動再取得、表示中 Data の保持、画面単位の Attempt と明示的な中断には、引き続きクライアントでの実行管理が必要。現在の取得契約を満たすための追加基盤は不要。 |

## 4. Loading と Header

Home の初回取得・Retry と Plan List の初回取得・Refresh では、共通 Overlay が見えている Header の下端から Viewport 下端まで、左右の余白を含めて覆う。Header が画面外までスクロールしたときは Viewport 上端を基準とする。見出しはフォーカス先として残し、取得対象のリンクやボタンを `inert` にする。Plan List の更新中はカードを保持し、Header の Tab 移動とページスクロールも利用できる。Loading の `role="status"` は `aria-busy` と `inert` の外に置く。

全幅モードは DOM 上で Header の直後に置く。SSR ではシェルの残りの領域を覆い、Hydration 後は実際の Header 下端と表示中の Viewport を計測して、折り返しやスクロールに追従する。

Spinner と文言は表示されている Overlay の中心より少し下に置く。Local の契約ではベールを対象領域に限定し、Indicator の位置もその領域の見えている範囲を基準とする。Home と Plan List は全幅モードを使用する。

### Spinner の Reduced Motion

修正前の固定 SHA `c9192cb` では Chrome の SSR と Hydration 後で CSS Modules のセレクタが一致し、styled-components の回転と Reduced Motion の明滅がそれぞれ動作した。報告された完全な無明滅はこの環境では再現しなかった。実測では、回転を外すと `transform` でできていた円の配置基準が内側の `spinnerBlock` から外枠へ移り、円の直径が 55 px から 110 px になった。

共通 `TravelPlanLoadingIndicator` は円の配置基準を CSS で明示する。通常は輪を回転させ、Reduced Motion では同じ形状のまま不透明度だけを変える。読み込み文言はどちらのモードでも表示する。

### Navigation と Focus

Header はルートごとの描画を維持した。Home は `HomePage`、Plan List は `PlanList` が担当し、どちらも Loading 領域の外にある。Plan List のサーバールートは開発環境と Scenario を検証して `currentHref` を渡す。共有 Layout では画面の `searchParams` が渡らず、同じ挙動を得るにはクライアントで URL を読むか、ルートから値を運ぶ仕組みが必要になる。既存の描画位置で Header を操作可能にできる案を採用した。 [Next.js の Layout とクエリパラメータ](https://nextjs.org/docs/app/api-reference/file-conventions/layout#query-params)

Retry・Refresh を起点に失われたフォーカスは画面側で復帰させる。取得中に Header などへ移したフォーカスは維持する。前回の Toast は Header 直下の通常フローに残し、ベールの上で操作できるようにする。表示と操作の変更は各画面の UI Reference に記録した。 [Home](../ui-reference/home-journey/behavior.md) [Plan List](../ui-reference/plan-list/behavior.md)

Plan List の通知はすべての画面幅で Header の直下に右寄せで置く。フォーカスに応じて固定配置と通常フローを切り替える案では、320 px でマウスを押した際に更新ボタンが 88 px 移動し、クリックが成立しなかった。通知を常に通常フローに置き、Header からフォーカスが移っても操作対象の位置を保つ。Chrome の同じ手順で押下と解放の間にボタンが移動せず、3 回目の取得が始まることを確認した。

## 5. 検証と未決事項

| 段階 | 実装コミット | 検証 |
| --- | --- | --- |
| A1 — UseCase | [`b5799f0`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/b5799f0b990ae58f452a933dc979ca30bfcc1269) | Lint・型検査・テスト 17 件・本番 Build、Chrome の既存回帰 8 ケース。任意の Signal の伝達、HTTP 結果と Preview の Attempt 計数。 |
| A2 — QueryExecution | [`b8869b0`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/b8869b0d0477fb5d29869a881969cde358611746) | Lint・型検査・テスト 17 件・本番 Build、Chrome の既存回帰 8 ケース。React DOM の回帰テストで Strict Mode、Data/Error の保持、同一 Error の連続失敗、Query 切替後とアンマウント後の旧結果の抑止。 |
| B — Loading | [`cc2fb21`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/cc2fb21dfc6a6e155c0898a1df0a81b4b9831bce) | Lint・型検査・テスト 17 件・本番 Build。Chrome で 320・390・1440 px の Loading、Header 操作と遷移時の中断、JST の日付をまたぐ取得、カード保持、連続通知、Retry／Refresh と通知のフォーカスを確認。 |
| 追加 — Preview 境界 | [`183f991`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/183f991b5abd4b274bf9d10ede3bfeec1040acab) | Fake Repository、Adapter の Attempt、React の Scenario 切替・寿命、通常 UI と Application の推移的な Import Graph。Lint・型検査・テスト 21 件・本番 Build。 |
| 追加 — Effect 命名 | [`adf148f`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/adf148f52f49901502183cc356a7586e4990273b) | 分離前後の Chrome 回帰 12 件。Home と Plan List の Scenario 切替で旧通信が中断され、次は Attempt 1。320 px の実マウス再取得、JST、Toast、Focus、Header 遷移、本番の Home SSR と Preview ページ／API の 404。Lint・型検査・テスト 21 件・本番 Build。 |

Chrome のアクセシビリティツリーで Loading の status、Header リンク、見出しが公開され、操作対象が `inert` の間はツリーから除外されることを確認した。スクロール、モーション軽減、フォーカスは実ブラウザで検証した。ネイティブのスクリーンリーダーによる読み上げは未検証。本番ビルドを Chrome で起動し、Home の利用不可表示と Preview ページ・API の 404 を確認した。

全幅化では、Chrome の 320・390・1440 px で Header の下端と Overlay の上端、Viewport の下端と Overlay の下端を比較した。初回取得、Retry、カードを保持した Refresh、視野に Header が戻るまでのスクロール、Header 遷移 Abort、320 px のマウス再取得と Toast の Focus を確認した。JavaScript を無効にした初期描画を 320×420・390×700・1440×900 px で確認した。Hydration 後は 320×185 px の短い画面でも取得中の文言が収まった。Local は一時フィクスチャで、短い領域とスクロール済みの長い領域を確認した。

読み込み応答をブラウザ側で保留し、両モードを複数周期観測した。通常は回転 Transform が変化し、Reduced Motion は回転を止めたまま不透明度が約 0.40–1.00 の範囲で変化した。いずれも文言を表示する。Lint、型検査、テスト 21 件、本番 Build も通過した。

未決事項は本番のデータ取得元と HTTP 契約、キャッシュ・再検証の要否、クライアントの中断を取得先がどう扱うかである。Preview の Fixture と HTTP 応答は開発時の検証契約として扱う。

- [PR #13 の設計比較・後続候補](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7064167781)
- [PR #14 の実装・受入条件](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14#issuecomment-7080291419)

- [Preview 境界と Effect 命名の追加指示](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14#issuecomment-7090277938)

- [全幅 Loading と Spinner の追加指示](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14#issuecomment-7091333197)
- [Indicator 配置の補足](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14#issuecomment-7091383722)

## #35 — Query Scope / Outcome Identity と UI Reaction

[独立 Review P3](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/35#discussion_r4883972289)、[Ne の相談](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/35#issuecomment-7613849459)、[Principal Architect の判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/35#issuecomment-7613886674)、[Ne の採用判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/35#issuecomment-7614046513) を受け、Owner 承認のもと限定的な公開契約の追加を実装する。検証結果は以下に記録し、独立再 Review による最終受入を待つ。

- `scopeId: symbol` は既存 QueryScope の Identity。Refresh で維持し、取得元変更（A → B → A を含む）・実 remount で変更する。Domain identity、cache key、request ID ではない。
- `outcomeId: symbol | undefined` は既存 QueryOutcome の Identity。初回取得前・Scope 切替で undefined、Pending 中は retained outcome とともに保持、新しい受理済み Success / Error で変更する。同一 Data / Error / 時刻でも変わる。
- `failureId` は settled error の outcomeId から導出。Pending 中は公開しない。completedAt の意味を変更しない。Identity 用の独立 React State を追加しない。
- これらは State Snapshot の Identity であり、Command の invocation-specific Completion Event や全未 commit 結果の配信契約ではない。Query Watcher の onDataUpdated / onFailure の意味は変更しない。
- UI Support の useQueryRefreshFocus は受理時の Scope / Outcome を intent に保持する。Scope 変更で破棄し、同 Scope の新 Outcome の非 Pending commit で一度消費。Caller が target / policy を選び、別 Control の Focus を奪わない。現在の committed UI Event と single-flight を前提とする Snapshot observation で、任意の古い closure や別 Caller の invocation との厳密な相関を保証しない。拒否は既存 intent を変更しない。
- 固定 Scope の明文化だけでは Pending commit 省略を解決しない。Caller の Scope 重複管理は避け、既存 Execution ownership を利用する。Promise を返す方式は DOM commit の保証にならず、今回不要な invocation contract を増やすため採用しない。Caller へ処理を戻すだけでも問題は残る。Nu の retry Promise / attempt identity / nextTick から得た知見は活かすが、Vue / React の Lifecycle を機械的に統一しない。

恒久 Test は Scope / Outcome identity、retained outcome、同一参照・同一時刻・Pending commit 省略、実 Query の Focus intent の消費・Scope 切替・後着・拒否・別 Caller・Focus 移動を対象にする。Nu 版、Command Execution、Query Watcher の実装は変更しない。

P3 修正後の固定 HEAD [199d5e0](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/199d5e036d0ba02d597692f0b8571fac80e04b11) は [CI 48741496111](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48741496111)（job 149834589891）で locked install / Lint / Typecheck / 289 runtime tests（fail 0 / skip 0、一時 Browser entry 1 件を含む）/ Production Build 成功。[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/149834824001) 成功。実 React / 実 Query の恒久追加 Test 5 件を含む。Production / Development Chrome の Home / List / Create、Toast / Focus / Loading / Modal、Touch emulation、日付の blur / submit、Picker viewport、422 / 201、Navigation Recovery の診断が両 mode で成功。診断コードは [固定 SHA の script](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/199d5e036d0ba02d597692f0b8571fac80e04b11/scripts/diagnostics/presentation-ui-support-browser-probe.mjs) と [CI entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/199d5e036d0ba02d597692f0b8571fac80e04b11/tests/presentation-ui-support-browser-probe.test.mjs) に記録し、最終 branch からこの2ファイルを除去する。製品 src と恒久 Test は変更しない。通常 CI / CodeQL の最終 HEAD 確認と羊の独立差分 Review は未完了。

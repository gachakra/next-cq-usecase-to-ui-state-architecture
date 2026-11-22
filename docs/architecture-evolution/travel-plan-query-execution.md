# Travel Plan Query Execution — 設計変遷

> PR #14 の実装記録（2026-11-22）。Before は PR #13 で確定した構成、After はこの PR で実装した構成を示す。

## 1. これまでに起きたこと

| 段階 | 実装・観測したこと | 状態・根拠 |
| --- | --- | --- |
| [PR #11](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/11) | Home「旅のつづき」とPlan Listに、それぞれ取得・中断・State更新を伴うClient-side UIが存在。取得元は共有していても非同期Request管理が重複していた | 既存実装。Merge Commit [`e6ff6a7`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e6ff6a7280a97c0226a1e0a407fe6c6865ec87de) |
| [PR #13](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13) | React非依存の `travelPlanListRead` と、`createTravelPlanListRequest` / `useTravelPlanListRequest` に取得の管理を分離。HomeとListの二重Stateを解消 | **実装・レビュー済み／Merge済み**。HEAD `9723925`、Merge Commit [`e4dbc9d`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e4dbc9dab1a082053cc902bf5b74730c3f72740d) |
| 本PR | 「一覧取得」というUseCaseをClassと依存構成で明示し、非同期取得Stateと遷移の所有者を `QueryExecution` にまとめる。同時にHomeとListのLoading UXの不整合を解消 | **実装・検証済み** |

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

実線は UI の描画・組み立て・契約の参照、破線は受け渡されたインスタンスを通る実行時の呼び出しを示す。

```mermaid
flowchart TB
  subgraph Routes["Next.js のルート"]
    HomePage["HomePage"]
    TravelPlansPage["TravelPlansPage"]
  end
  subgraph UI["画面"]
    Header["MichiHeader"]
    Home["HomeJourney"]
    HomePreview["HomeJourneyPreview"]
    HomeContent["HomeJourneyContent"]
    ListPreview["PlanListPreview"]
    List["PlanList"]
    Loading["TravelPlanLoadingRegion"]
  end
  subgraph Composition["UseCase と Preview 取得元"]
    Compose["useTravelPlanListUseCase"]
    UseCase["TravelPlanListUseCase（非公開 Class）"]
    PreviewSource["createPlanListPreviewDataSource"]
    PreviewRead["Preview の取得関数（Scenario と Attempt を保持）"]
    Endpoint["GET /api/dev/travel-plans"]
  end
  subgraph Execution["画面単位の取得管理"]
    Hook["useQueryExecution"]
    Result["QueryExecution&lt;Data&gt; 契約"]
  end

  HomePage --> Header
  HomePage --> Home
  Home -->|開発 Preview| HomePreview
  Home -->|本番の利用不可表示| HomeContent
  HomePreview -->|取得状態を渡す| HomeContent
  TravelPlansPage -->|開発 Guard と Scenario 検証| ListPreview
  ListPreview -->|UseCase と currentHref を渡す| List
  List --> Header
  HomePreview --> Compose
  ListPreview --> Compose
  Compose --> UseCase
  Compose --> PreviewSource
  HomePreview --> Hook
  List --> Hook
  Hook --> Result
  HomeContent -->|isPending| Loading
  List -->|isPending| Loading
  Hook -.->|execute と Signal| UseCase
  PreviewSource -->|生成| PreviewRead
  UseCase -.->|取得と Signal| PreviewRead
  PreviewRead -->|HTTP と Attempt| Endpoint
```

両画面で同じ Hook と Loading コンポーネントを使う。UseCase、取得状態、Attempt は各画面の寿命に従う。

### UseCase と QueryExecution

- `useTravelPlanListUseCase` は、モジュール内の非公開 Class と Preview 取得元を組み立てる。構成を React の State に保持し、同じ Scenario の再描画では取得元と試行回数を再利用する。Scenario が変わると構成を入れ替える。UseCase の `execute(options?)` は React や画面操作に依存せず、指定された Signal を Preview の `fetch` まで渡す。
- `useQueryExecution` は画面ごとに 1 インスタンス作られ、取得結果と進行中のリクエストを所有する。初回は Pending で、再取得中は直前の Data または Error を保持しながら Success/Error フラグを下げる。成功したら今回の Data と完了時刻を保存し、失敗したら Data と時刻を消す。同じ Error はそのまま返し、Error 以外の例外は `cause` を持つ Error に包む。
- `completedAt` は Data に対応する時刻で、Home が JST の基準日を決めるために使う。`failureId` は受理した失敗ごとの読み取り専用の Symbol で、Home と Plan List がコミット後の Toast を発行するために使う。Home は表示中の通知を重複させず、Plan List は失敗ごとに通知を追加する。
- Cleanup は進行中のリクエストを中断する。Scope とリクエストの識別子を確認し、通信が Signal を無視しても古い結果を画面に反映しない。Strict Mode の最初の setup が通信前に取り消された場合は、その setup から取得を開始しない。サーバー側の処理まで止まるかどうかは取得先に依存する。
- Preview 取得元は、HTTP エラーと JSON 取得成功を Attempt に数える。中断、通信失敗、JSON 解析失敗では進めない。Home の本番利用可否と Plan List／API の開発限定 Guard は画面・ルートの責務に残す。

### 比較した代替案

| 案 | 判断 |
| --- | --- |
| PR #13 の専用関数と Request 管理を維持 | 2 画面で再利用できる小さな起点だった。今回は UseCase の呼び出し契約を明示し、状態の生成・遷移と Lifecycle を一箇所で追える構成にした。 |
| `useMemo` で UseCase と Preview を生成 | Scenario が同じ間の再計算を省けるが、キャッシュはインスタンスの寿命を保証しない。Attempt と同じ寿命を持つ構成には State を使う。 |
| Toast を `isError` と `error` だけで監視 | 同一 Error の連続失敗で Pending の描画がバッチ処理により省略された場合、監視する値が変わらない。失敗単位の `failureId` を既存 Snapshot に含める。 |
| Suspense／サーバー初回取得／キャッシュの導入 | この Preview の手動再取得、表示中 Data の保持、画面単位の Attempt と明示的な中断には、引き続きクライアントでの実行管理が必要。現在の取得契約を満たすための追加基盤は不要。 |

## 4. Loading と Header

Home の初回取得・Retry と Plan List の初回取得・Refresh では、`TravelPlanLoadingRegion` が同じ Spinner・Overlay・文言を表示する。タイトルを読める位置に保ち、取得対象のリンクやボタンを `inert` にする。Plan List の更新中はカードを領域内に保持する。Loading の `role="status"` は `aria-busy` の領域と `inert` の外に置き、通常の Tab 移動とページスクロールを利用できるようにした。

Header はルートごとの描画を維持した。Home は `HomePage`、Plan List は `PlanList` が担当し、どちらも Loading 領域の外にある。Plan List のサーバールートは開発環境と Scenario を検証して `currentHref` を渡す。共有 Layout では画面の `searchParams` が渡らず、同じ挙動を得るにはクライアントで URL を読むか、ルートから値を運ぶ仕組みが必要になる。既存の描画位置で Header を操作可能にできる案を採用した。 [Next.js の Layout とクエリパラメータ](https://nextjs.org/docs/app/api-reference/file-conventions/layout#query-params)

Retry・Refresh を起点に失われたフォーカスは画面側で復帰させる。取得中に Header などへ移したフォーカスは維持する。前回の Toast は取得中も残り、Header を覆わない位置に置かれる。表示と操作の変更は各画面の UI Reference に記録した。 [Home](../ui-reference/home-journey/behavior.md) [Plan List](../ui-reference/plan-list/behavior.md)

Plan List の通知はすべての画面幅で Header の直下に右寄せで置く。フォーカスに応じて固定配置と通常フローを切り替える案では、320 px でマウスを押した際に更新ボタンが 88 px 移動し、クリックが成立しなかった。通知を常に通常フローに置き、Header からフォーカスが移っても操作対象の位置を保つ。Chrome の同じ手順で押下と解放の間にボタンが移動せず、3 回目の取得が始まることを確認した。

## 5. 検証と未決事項

| 段階 | 実装コミット | 検証 |
| --- | --- | --- |
| A1 — UseCase | [`b5799f0`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/b5799f0b990ae58f452a933dc979ca30bfcc1269) | Lint・型検査・テスト 17 件・本番 Build、Chrome の既存回帰 8 ケース。任意の Signal の伝達、HTTP 結果と Preview の Attempt 計数。 |
| A2 — QueryExecution | [`b8869b0`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/b8869b0d0477fb5d29869a881969cde358611746) | Lint・型検査・テスト 17 件・本番 Build、Chrome の既存回帰 8 ケース。React DOM の回帰テストで Strict Mode、Data/Error の保持、同一 Error の連続失敗、Query 切替後とアンマウント後の旧結果の抑止。 |
| B — Loading | [`cc2fb21`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/cc2fb21dfc6a6e155c0898a1df0a81b4b9831bce) | Lint・型検査・テスト 17 件・本番 Build。Chrome で 320・390・1440 px の Loading、Header 操作と遷移時の中断、JST の日付をまたぐ取得、カード保持、連続通知、Retry／Refresh と通知のフォーカスを確認。 |

Chrome のアクセシビリティツリーで Loading の status、Header リンク、見出しが公開され、操作対象が `inert` の間はツリーから除外されることを確認した。スクロール、モーション軽減、フォーカスは実ブラウザで検証した。ネイティブのスクリーンリーダーによる読み上げは未検証。本番ビルドを Chrome で起動し、Home の利用不可表示と Preview ページ・API の 404 を確認した。

未決事項は本番のデータ取得元と HTTP 契約、キャッシュ・再検証の要否、クライアントの中断を取得先がどう扱うかである。Preview の Fixture と HTTP 応答は開発時の検証契約として扱う。

- [PR #13 の設計比較・後続候補](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/13#issuecomment-7064167781)
- [PR #14 の実装・受入条件](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/14#issuecomment-7080291419)

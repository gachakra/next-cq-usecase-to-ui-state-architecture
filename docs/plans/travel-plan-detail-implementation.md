# Travel Plan Detail — 実装・検証記録

## Scope / 正本

#36 は基本情報の読み取り専用 Detail。正式受入済み Reference package tree `3f677a39fa58cdbe2b58e7b30bc0b8fad47b4970` の原本22ファイルを変更せず保持する。製品契約は behavior.md。Visit / Place、Budgeting、Edit / Update、Create 成功後の遷移変更は対象外。

## Server Find

従来の公開サンプル ID は表示専用文字列だった。小文字 canonical UUID v7 の Route 受理境界を維持して List → Detail を接続するため、5件に固定の合成 UUID v7 を割り当て、同じ基本情報レコードから従来の Summary を導出する。タイトル・日付・地域名・ready・visitNames は維持し、新しい Visit model は導入しない。従来のサンプルに存在しなかった説明・Highlights は未設定／空とし、表示用 Reference から架空の取得データを移さない。新規作成データは既存の in-memory Store を共有し、Find は TTL の整理と defensive copy を行う。容量・Create の契約は変更しない。GET /api/travel-plans/[id] は ID/query を検証し、独立した Server Response Schema・no-store・trace を使い、400 / 404 / 500 を区別する。List 専用 Test Fixture は変更しない。

## Application / HTTP Boundary

Nu 比較対象: `eca3a13eb6bc07698a0c2f3469e8acbe2151eda2`。Find の Application error の意味変換・browser-safe 定義は採用し、import と Ne の中断契約に適応。Nu の TravelPlanWithPlaces / FindResponseSchema は Visit / Place を要求するため移植しない。既存基本情報の TravelPlanResponseSchema / TravelPlanMapper を再利用し、Find の応答 ID と日付順を追加検証する。Repository / UseCase は明示 catch で signal.reason を保持し、Decorator の無条件変換を避ける。Create / List の既存実行契約を変更しない。List 専用 Fake は Find を明示拒否する。Find UseCase は ID と DI repository の組で render 中に更新し、QueryExecution の Scope 切替へ接続する。時計・表示・DOM は Application Operation に持ち込まない。

## Presentation / UI

Route page で canonical ID を受理し、不正形式は notFound()、存在しない正しい ID は Query error とする。Header の List section は子 pathname でも aria-current=location。PlanDetail は #35 の Scope / Outcome Identity を使用し、既存 LoadingRegion / LoadingContent / Toast を再利用。Focus は Detail の実要件として useQueryRefreshFocus に statusRef の opt-in を追加する。従来の Home / List の body 復帰は変更せず、Detail は Pending commit 時に起点から status へ退避し、解除時に同じ status に残る Focus だけを接続済み起点へ preventScroll で戻す。Scope 切替で intent を破棄し、旧 status に残った Focus を解放する（新 Scope の起点へ復帰しない）。Pending commit 省略で新 Outcome を消費する。既存 callback policy と status 退避 policy を排他的な第3引数とし、Detail で使用しない callback を渡さない。

東京暦日を useSyncExternalStore による browser clock 購読として分離する。分境界・visibilitychange・pageshow に追従し、SSR / hydration は未確定の空ラベル。取得結果や Query identity を時計に依存させない。PlanDetailOverview は純粋 projection。未取得と取得済みの optional empty を区別する。編集導線は未実装なので disabled link 表現のみとし、fake href は設定しない。Reference の長い連続英数字が切れる制約は overflow-wrap:anywhere で改善する。既存の refresh SVG asset / Shell token を使用する。

## 検証結果

- 恒久 Test 301/301: [CI 48818142898](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48818142898)。#35 の288件に13件を追加し、実 handler / HTTP / Store / UseCase、境界・エラー・純粋 projection、実 React Component の Lifecycle を確認。初回 Component Test で通知境界の Test Adapter が alias 解決により迂回されたため、react-toastify package 境界で捕捉するよう修正した。製品 Toast の契約を変更する修正ではない。
- 固定検証 SHA `6a6b45fc08fafe180a8f96948e524e15fb45ee3c`: [CI 48818450363](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48818450363/job/150100442917) で Lint / Typecheck / Test 302/302 (fail 0, skip 0) / Build 成功。[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/150100784955) 成功。302件のうち1件は一時 Chrome 診断の実行 entry。
- Chrome Production / Development 両モード: NE_DETAIL_LIFECYCLE、NE_DETAIL_PRESENTATION、NE_DETAIL_ROUTE が成功。List → Detail の実 GET、初回表示、保持・再取得、503×2・不正 DTO、Recovery、通知寿命、Loading status への退避・起点復帰・Header Focus 保持、遷移による Abort・旧結果抑止。失敗応答は診断用 browser fetch interception、成功・対象なしは実 HTTP。実 POST で作成した ID の Detail、320px 幅で説明・Chip の overflow なし、pre-wrap、重複を含む Highlights の順序、44×44px action、日付の1列化を確認。時刻を制御して visibilitychange による JST 分類更新と GET 不増加を確認。実404（正しい形式の存在しない ID）と不正 ID の Route 拒否を区別した。
- Component Test: StrictMode、同一 mount の A→B→A、旧 Scope の Abort・後着結果・Focus intent、同一 Data/Error の即時結果と Pending commit 省略、分境界・復帰イベント・timer cleanup を検証。Query Execution / Watcher / Command Execution のソースは変更していない。
- 既存 Home / List / Create の Chrome 回帰は同じ CI の両モードで成功。診断コードの証拠は [固定 SHA の script](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/6a6b45fc08fafe180a8f96948e524e15fb45ee3c/scripts/diagnostics/plan-detail-browser-probe.mjs) と [Test entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/6a6b45fc08fafe180a8f96948e524e15fb45ee3c/tests/plan-detail-browser-probe.test.mjs) に保持し、最終差分から一時診断2ファイルだけを除去する。恒久 Test 301件を保持。
- Reference tree は原本22ファイルの blob SHA と一致する。公開サンプル ID の変更に伴う既存 List / Create の差分はデータ整合と回帰 Test に限定。

## 残存課題 / Review

- Edit の実動作 Link、Visit / Place、Budgeting、Update は後続 Task。開発用 List 専用 Fake の表示 ID では実 Find を行わない（通常 API の UUID v7 のみ Detail が受理する）。永続化・Store の容量/TTL 契約は従来どおり。
- Chrome 自動診断で確認した範囲を超える実機 Touch/Pen、Safari/Firefox、支援技術での操作や目視の全画面比較は未検証。独立 Review で Reference との視覚的整合と Focus/Accessibility を確認する。
- ローカル実行環境は locked runtime と一致せず GitHub へ直接 clone できなかったため、実行検証は GitHub CI による。個別の結果は上記の固定 SHA に紐付ける。
- 一時診断除去後の最終 HEAD の通常 CI を確認し、羊の独立 Review と Owner の Merge 判断を待つ。

### 独立 Review P3 対応 — 通知 Focus の Scope

[指摘](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#discussion_r4890379665) を受け、Owner の了解のもと Detail の通知発行時の scopeId と Close 時の committed scopeId を照合する。useLayoutEffect / cleanup で有効範囲を同期し、Render 中の ref 更新は行わない。Scope 変更・実 unmount 後は復帰を拒否するが通知自体は保持し、既存 NotificationClose の fallback に委ねる。同一 Scope の復旧後は接続済み・操作可能な更新ボタンへ従来どおり復帰する。QueryExecution / Watcher / Toast の共有契約は変更しない。実 NotificationClose を使った恒久 Component Test を追加。[CI 48824342495](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48824342495) では両 UI 修正後の恒久 Test 302/302、fail 0、skip 0 を確認した。

### 独立 Review P3 対応 — Kicker の配色

[指摘](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#discussion_r4890379692) に対して Owner は Reference の coral を採用する判断。Detail 固有の kicker / eyebrow を同じ coral (#d87356) に揃える。低コントラストの課題は残るが、今回は既存 Visual Identity を優先し、Reference・他画面・Shell の token は変更しない。実 Browser の再照合は独立再 Review の確認事項。

### 独立 Review P3 対応 — Response Schema Failure の Traceability

[指摘](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#discussion_r4890379684) と [NuNe との協議・採用判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#issuecomment-7628142292) に基づき、Body と traceId を同じ HttpApiTransportResponse に保持する。HttpApiClient.request() の DTO 戻り値は維持し、Response Schema Failure の original ZodError / traceId を ApiResponseSchemaContractError に保持する。既存 Error Translation・Query / Command Execution・再送契約を変更しない。

詳細・比較案・実 HTTP 証拠は [HTTP Response Traceability Evolution](../architecture-evolution/http-response-traceability.md) を参照。固定 SHA `ad54a5cf909a5c5eb08d939dd946ad1b43e12e61` の [CI 48832610446](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48832610446) で Lint / Typecheck / 恒久 Runtime Test 310/310（fail 0、skip 0）/ Build が成功。 Mapper failure は空白 title の実 HTTP 特性 Test で再現済みだが今回未解決。Nu 側の実行検証・適応も独立 Task。独立再 Review と Owner の判断を待つ。UI 修正後および HTTP 修正後の新規 Browser 診断は未実施。

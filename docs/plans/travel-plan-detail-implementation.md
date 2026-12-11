# Travel Plan Detail — implementation record

## Scope and source

#36: read-only basic information. Accepted Reference package tree `3f677a39fa58cdbe2b58e7b30bc0b8fad47b4970` (22 original files) is retained unchanged. behavior.md is the product contract. Visit / Place, Budgeting, Edit / Update and Create success destination are excluded.

## Server Find

Existing public sample IDs were display-only strings. To make List → Detail usable under the canonical lowercase UUID v7 route boundary, assign five fixed synthetic v7 IDs and derive the existing summary from the same basic-information records. Preserve titles, dates, region names, ready and visitNames; no new Visit model. Optional description and highlights are absent / empty in these sample records, not invented from display-only UI fixtures. Created records use the same existing in-memory Store; Find prunes TTL and returns a defensive copy. No changes to capacity or Create behavior. GET /api/travel-plans/[id] validates ID/query, uses the existing independent Server Response Schema and no-store / trace, distinguishes 400 / 404 / 500. List test-only fixtures remain unchanged.

## Application / HTTP Boundary

Nu 比較対象: `eca3a13eb6bc07698a0c2f3469e8acbe2151eda2`。Find の Application error の意味変換・browser-safe 定義は採用し、import と Ne の中断契約に適応。Nu の TravelPlanWithPlaces / FindResponseSchema は Visit / Place を要求するため移植しない。既存基本情報の TravelPlanResponseSchema / TravelPlanMapper を再利用し、Find の応答 ID と日付順を追加検証する。Repository / UseCase は明示 catch で signal.reason を保持し、Decorator の無条件変換を避ける。Create / List の既存実行契約を変更しない。List 専用 Fake は Find を明示拒否する。Find UseCase は ID と DI repository の組で render 中に更新し、QueryExecution の Scope 切替へ接続する。時計・表示・DOM は Application Operation に持ち込まない。

## Presentation / UI

Route page で canonical ID を受理し、不正形式は notFound()、存在しない正しい ID は Query error とする。Header の List section は子 pathname でも aria-current=location。PlanDetail は #35 の Scope / Outcome Identity を使用し、既存 LoadingRegion / LoadingContent / Toast を再利用。Focus は Detail の実要件として useQueryRefreshFocus に statusRef の opt-in を追加する。従来の Home / List の body 復帰は変更せず、Detail は Pending commit 時に起点から status へ退避し、解除時に同じ status に残る Focus だけを接続済み起点へ preventScroll で戻す。Scope 切替で intent を破棄し、旧 status に残った Focus を解放する（新 Scope の起点へ復帰しない）。Pending commit 省略で新 Outcome を消費する。既存 callback policy と status 退避 policy を排他的な第3引数とし、Detail で使用しない callback を渡さない。

東京暦日を useSyncExternalStore による browser clock 購読として分離する。分境界・visibilitychange・pageshow に追従し、SSR / hydration は未確定の空ラベル。取得結果や Query identity を時計に依存させない。PlanDetailOverview は純粋 projection。未取得と取得済みの optional empty を区別する。編集導線は未実装なので disabled link 表現のみとし、fake href は設定しない。Reference の長い連続英数字が切れる制約は overflow-wrap:anywhere で改善する。既存の refresh SVG asset / Shell token を使用する。

## Verification status

Implementation in progress. Runtime / Browser / independent review evidence is not yet established for this branch.

# HTTP Response Traceability — Response Schema Validation と DTO Mapping の境界

> 2026-12-12 — Ne #36 の Detail Vertical Slice における独立 Review、NuNe Principal Architect との協議、Owner の判断を受けた設計変遷。今回の確定契約と未解決事項を区別する。

## 1. 背景と問題

[羊の P3](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#discussion_r4890379684) は、x-trace-id 付き HTTP 200 で要求 ID と応答 ID が異なる場合、または予定日付が逆順の場合に、Find が正しく InvalidData を返す一方、RepositoryError / UseCaseError / UiError まで traceId が伝播しないことを指摘した。非成功 HTTP と JSON decode failure は既存 Adapter が traceId を Error に保持するため伝播していた。

従来の HttpApiTransport は正常 decode した Body だけを unknown として返した。HttpApiClient が Response Schema を検証する時点で Header の trace が既に失われていた。これは Error Translation の不足ではなく、その手前の technical boundary の情報消失である。

## 2. 設計判断

[PR Conversation に記録した相談・回答・採用判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#issuecomment-7628142292) を参照。Owner は案 A の限定採用を了承した。

- 案 A（採用）: decode 済み Body と対応する traceId を同一 Value Contract として返す。
- 案 B: native Response / ofetch raw response の直接返却。Framework Adapter の差異と不要な metadata を共通 Client に持ち込むため見送る。
- 案 C: Body の戻り値を維持し metadata callback を追加。Response と trace の経路を分離する追加 Protocol が不要なため見送る。
- 案 D: Find 固有の Header / Schema 処理。共通 technical boundary の責務を Context Infrastructure へ漏らし、他 Operation の問題を残すため見送る。

## 3. 採用契約

[HttpApiTransportResponse](../../src/support/Http/HttpApiTransportResponse.ts) は readonly body: unknown と readonly traceId: TraceId | undefined を持つ。項目自体は必須であり、値を取得できない場合だけ undefined とする。status / 全 Header / URL / native Response を追加しない。TraceId.tryParse の既存受理条件は変更しない。

[createFetchTransport](../../src/support/Http/createFetchTransport.ts) は同一 HTTP Response の Body と traceId を対応付ける。HTTP 非成功・JSON decode failure・AbortSignal の既存処理を維持する。共有 lastResponse / lastTraceId や可変 global metadata を設けない。

[HttpApiClient](../../src/support/Http/HttpApiClient.ts) は Body のみを Schema で検証し、Response Schema Failure の original ZodError instance を cause として、同じ応答の traceId を [ApiResponseSchemaContractError](../../src/support/Http/errors/ApiResponseSchemaContractError.ts) に保持する。ZodError 自体を書き換えない。非 ZodError の Schema callback 例外は一律に contract violation へ変換しない。Request Schema Failure は HTTP 発行前に生じるため架空の Server trace を付与しない。

既存 RepositoryError / UseCaseError / UiError の trace extraction と意味変換を変更せずに接続する。内部診断情報を表示文言に追加しない。HttpApiClient.request() の公開戻り値は従来どおり Schema output、Schema 未指定時は unknown Body 自体。Request Schema input / parse output と AbortSignal / original abort reason の契約を維持する。

HTTP 200 / 201 の後段処理が失敗したことは、Server の Command が未実行であることや再送の安全性を保証しない。自動 Retry、Command 再実行、Query / Command Execution の契約変更を導入しない。

## 4. 検証証拠

[HttpApiClient Test](../../tests/http-api-client.test.mjs) は正常 decode の Value Contract、trace 欠落・空 Header、original ZodError の identity と cause chain、非 ZodError の callback 例外、同一 Client の並行 Request の逆順完了、Schema transform / Schema 未指定の Body identity、HTTP 201 後の検証失敗と POST 1回、既存 Request Schema Failure / abort reason を検証する。型 Test は traceId 必須・readonly・TraceId 型と unknown Body を確認する。

[Find Test](../../tests/travel-plan-find.test.mjs) は loopback HTTP Server で制御した外部応答を、実 native fetch / Transport / Client / Repository / UseCase / UiError に通す。製品 handler が不正応答を生成するという主張ではない。ID 不一致、逆順日付、不正 DTO の original ZodError と各階層の trace、並行 Request、非成功 HTTP / JSON decode failure、安全な表示文言を検証する。

実 HTTP の新規3 Test は固定 SHA `cdd59c369d0f2e0d991241a45edfd9901db296bc` の [CI 48832453162](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48832453162) で成功した。一方、この run の既存 Create contract Test は ApiResponseSchemaContractError の constructor parameter property が Node native strip-only loader で実行できず失敗した。Test loader を緩めず、明示 readonly field と constructor 代入へ修正した。

固定 SHA `ad54a5cf909a5c5eb08d939dd946ad1b43e12e61` の [CI 48832610446](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48832610446) で Lint / Typecheck / 恒久 Runtime Test 310/310（fail 0、skip 0）/ Build が成功。

## 5. 未解決 — DTO Mapping / Domain Reconstruction Failure の Traceability

Principal Architect の Source 分析を受け、実 HTTP 特性 Test で再現した。正常な他項目を持つ HTTP 200 Response に title: "   " と x-trace-id を付与すると、TravelPlanResponseSchema の min(1) / max(80) は成功するが、TravelPlanMapper.toDomain() 内の TravelPlanTitle.parse() は trim 後の空文字に RangeError を返す。Repository / UseCase は InvalidResponse / InvalidData として適切に分類し、安全な UiError を返す一方、request() は DTO のみを返しているため traceId は失われる。

今回の採用契約は Response Schema Validation Failure に限定する。この特性 Test の undefined assertion は現在の制約を示し、望ましい恒久契約ではない。後続の設計で変更する。Transport Validation と Domain Invariant は別責務であり、この問題を避けるためだけに Domain Invariant をすべて Zod へ移さない。Mapper への独自 metadata injection や Error の書換えも今回導入しない。

後続の設計候補（未採用）:

- HttpApiResponse<Data> 等、検証済み DTO と metadata の明示 Value Contract。
- metadata 付き取得 API を既存 request() と区別する方式。
- Mapping の実行範囲を指定して response metadata を failure 境界まで保持する方式。

比較に際しては Infrastructure ownership、Domain の独立性、Schema output の型、original cause / trace、Query / Command の差異、成功応答後の Command 再送リスクを検証する。今回で HTTP Response Traceability 全体を解決済みとは扱わない。

## 6. Nu への知見還元（独立 Task）

Nu 固定比較 SHA `eca3a13eb6bc07698a0c2f3469e8acbe2151eda2` の app/support/Http/HttpApiClient.ts と createHttpApiClient.ts は同じ Body のみの正常終了契約を持つ。Nu 側の実行時再現はまだ行っていない。$fetch.raw() 等の適応、SSR / Hydration、ofetch Error の契約、既存 Test と実 HTTP での検証を独立 Task とする。Ne の実装を機械移植せず、共通意味契約として評価する。

#36 は Draft / 未 Merge。独立再 Review と Owner の最終判断を経る。

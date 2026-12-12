# HTTP Response Traceability — Response Schema Validation と DTO Mapping の境界

> 2026-12-12 — §1–6 は #36 の歴史記録。#36 は Merge Commit `1384bb647f11638ad5791d4893a741f50814002c` で統合済み。#37 は独立 Review を経て Merge Commit `645322810c025b02d39534333834cb9f96fa5ed2` で統合済み。§7 は当時の記録、現行の WithMeta 配置は §8 を参照。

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

## 5. #36 時点の未解決事項 — DTO Mapping / Domain Reconstruction Failure の Traceability

Principal Architect の Source 分析を受け、実 HTTP 特性 Test で再現した。正常な他項目を持つ HTTP 200 Response に title: "   " と x-trace-id を付与すると、TravelPlanResponseSchema の min(1) / max(80) は成功するが、TravelPlanMapper.toDomain() 内の TravelPlanTitle.parse() は trim 後の空文字に RangeError を返す。Repository / UseCase は InvalidResponse / InvalidData として適切に分類し、安全な UiError を返す一方、request() は DTO のみを返しているため traceId は失われる。

今回の採用契約は Response Schema Validation Failure に限定する。この特性 Test の undefined assertion は現在の制約を示し、望ましい恒久契約ではない。後続の設計で変更する。Transport Validation と Domain Invariant は別責務であり、この問題を避けるためだけに Domain Invariant をすべて Zod へ移さない。Mapper への独自 metadata injection や Error の書換えも今回導入しない。

後続の設計候補（未採用）:

- HttpApiResponse<Data> 等、検証済み DTO と metadata の明示 Value Contract。
- metadata 付き取得 API を既存 request() と区別する方式。
- Mapping の実行範囲を指定して response metadata を failure 境界まで保持する方式。

比較に際しては Infrastructure ownership、Domain の独立性、Schema output の型、original cause / trace、Query / Command の差異、成功応答後の Command 再送リスクを検証する。今回で HTTP Response Traceability 全体を解決済みとは扱わない。

## 6. Nu への知見還元（独立 Task）

Nu 固定比較 SHA `eca3a13eb6bc07698a0c2f3469e8acbe2151eda2` の app/support/Http/HttpApiClient.ts と createHttpApiClient.ts は同じ Body のみの正常終了契約を持つ。Nu 側の実行時再現はまだ行っていない。$fetch.raw() 等の適応、SSR / Hydration、ofetch Error の契約、既存 Test と実 HTTP での検証を独立 Task とする。Ne の実装を機械移植せず、共通意味契約として評価する。

#36 の当初記録は以上。独立最終 Review を経て main に統合済み。

## 7. #37 — Response Mapping Traceability への発展

[#37](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37) / [Owner・Principal Architect の最終設計判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7646963984) / [実装・検証記録](../plans/http-response-mapping-traceability.md#8-最終設計承認実装結果2026-12-12)。

#36 で Transport→Client の trace 消失を解決したが、Client→Context Infrastructure の正常 DTO 戻り値では meta を保持できなかった。#37 はこの後段の境界を対象とする。#36 の Schema Failure / Transport / abort contract は維持し、request() の正常戻り値だけを以下へ変更する。

```ts
export type WithMeta<Data, Meta> = {
  readonly data: Data
  readonly meta: Meta
}

export interface HttpResponseMeta {
  readonly traceId: TraceId | undefined
}
```

[WithMeta](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Value/WithMeta.ts) は HTTP-independent な Value Contract。[HttpResponseMeta](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/HttpResponseMeta.ts) は HTTP-specific な metadata。別の短縮 Alias、Wrapper Framework は設けない。HttpApiTransportResponse は未検証 Body + traceId のまま。[HttpApiClient](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/HttpApiClient.ts) は WithMeta<SchemaOutput, HttpResponseMeta> を返し、schema 未指定時は WithMeta<unknown, HttpResponseMeta>。全 Caller を移行した。別 metadata API は現行規模では不要で、見落としを防ぐため採らない。

[HttpResponseMapping.apply](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/HttpResponseMapping.ts) が同期 mapping の narrow scope を提供し、[ApiResponseMappingError](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/errors/ApiResponseMappingError.ts) は original thrown value と response.meta.traceId を保持する。Context が Mapper と timing を選び、成功時は Mapped 自体を返す。汎用 WithMeta に operation を持たせず、Client の callback API に Domain reconstruction を持ち込まない。明示 catch と比較して、3 Caller の同じ技術処理を名前付き概念に閉じた。同期型制約は通常の async / Promise を拒否するが widening 等は保証しない。List の nested inline mapper では locked compiler の推論制約に対して入力型を明示した。

Mapping Error 自体は InvalidResponse を意味しない。Concrete TravelPlanRepositoryError は direct cause の既知 TravelPlanInvariantError + code によって分類する。InvalidTitleLength code を既存 TravelPlanInvariantError に追加し、Title parser の native RangeError を置換した。Create 入力 Title は InvalidTitle、Find 応答の既知 invariant は InvalidData、Create 応答の既知 invariant は Unexpected。任意の mapping programming failure は Unexpected。生 RangeError / DomainInvariantError の一律分類を限定的に廃止した。Domain invariant の Zod への移動や original Error mutation は行わない。

固定 SHA `aec13d614c0a4976ba0308adfd34d7a890a6b739` の [CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48947173736) で320/320、Lint / Typecheck / Build、[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/150545810697) 成功。HTTP 200 / 201 の空白 title を実 loopback HTTP で再現し、original Domain Error identity と同一 Response の traceId が Find / Create の UiError まで伝播する。201 の制御応答は POST 1回、入力不正は HTTP 0回。製品の保存状態は制御応答から推定しない。正常 Create→List→Find と ingress/status 回帰、並行逆順、trace 欠落、Schema failure、abort reason、programming failure、実 React Test も成功。

### 残存範囲

- List の technical Mapping Error は trace を保持するが、List UseCase / UiError generic fallback は従来契約のまま。UiError まで trace が伝播すると扱わない。
- 非 ZodError の Schema callback failure は #36 の契約を維持する。すべての例外・複数応答・非同期 orchestration の trace を保証する mechanism ではない。Header 欠落と cause origin trace の fallback は区別する。
- 201 後の failure は未保存や安全な再送を保証しない。自動 retry や Command Completion の変更なし。
- 独立 Review と修正後の Browser 検証は別途必要。#37 は PlanEdit の必須前提ではない。

### Nu への還元対象

Nu #138 は #36 の確定契約と HTTP AbortSignal の独立 Task。#37 の契約を先取りさせない。#37 の採用・検証・統合後、上記固定 Source をもとに WithMeta / HttpResponseMeta、request() の直接 Value Contract、HttpResponseMapping / ApiResponseMappingError、Context 固有の Title invariant と direct-cause 分類の移行を独立 Task として整理する。Nu 側の $fetch adapter、SSR/Hydration、Cancellation、Error Architecture / Caller を独立して確認し、機械移植はしない。今回 Nu Repository は変更していない。

## 8. WithMeta の Envelope 配置確定（2026-12-12）

[Owner / Principal Architect の追加判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7649169476) に基づき、WithMeta を旧 Value directory から [src/support/Envelope/WithMeta.ts](../../src/support/Envelope/WithMeta.ts) に移動する。Envelope は Data と同じ値に対応する付随情報を関連付ける HTTP-independent な Value Contract の構造的 Concept であり、Meta の意味と所有は利用側に残す。§7 の固定 SHA / Source link は #37 当時の歴史記録。

WithMeta の型名・型引数・readonly data/meta と HTTP / Mapping / Error の意味契約は変更しない。HTTP 固有の HttpResponseMeta / HttpResponseMapping / ApiResponseMappingError は Http 配置を維持。旧 path 互換 re-export は設けない。将来 WithMeta<readonly TravelPlan[], PaginationMeta> のような組合せを第一候補として検討するが、PaginationMeta / WithPagination / WithHeader / WithPayload や汎用 Wrapper Framework は今回実装・確定しない。

Nu #141 の移植時から Envelope を採用する。Ne の配置修正後の固定 Source を共有し、Nu 独立実装や PlanEdit の進行をブロックしない。

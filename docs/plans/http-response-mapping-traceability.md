# HTTP Response Mapping Traceability — Design proposal

> Status: #37 統合済み（Merge Commit `645322810c025b02d39534333834cb9f96fa5ed2`）。§1–9 は #37 当時の設計・実装・検証記録。現行 WithMeta の配置は §10 を参照。

## 確定した事実

固定比較元 main `1384bb647f11638ad5791d4893a741f50814002c`。[#36](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36) / [Architecture Evolution](../architecture-evolution/http-response-traceability.md) / [独立最終 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#pullrequestreview-6303572992)。

実 loopback HTTP の正常な他項目を持つ HTTP 200 response に title: "   " と有効な x-trace-id を含めると、Response Schema は成功し、TravelPlanMapper.toDomain 内の TravelPlanTitle.parse は RangeError となる。InvalidResponse / InvalidData と安全な UI message は保持されるが traceId は undefined。独立 Reviewer も確認済み。現在の特性 Test は制約の記録であり、望ましい恒久契約ではない。

現行 request() は schema.output / unknown body のみを返し、transport 内の metadata は検証後に破棄する。Transport / Schema / Mapping / Domain reconstruction は独立した責務。

## 当初の比較対象（設計経緯）

1. HttpApiResponse<Data> 等の明示的な validated DTO + metadata Value Contract を request() の戻り値とする。全 Caller の変更範囲、単純 body-only Operation の ergonomics、DTO 型推論を評価。
2. metadata を必要とする Caller 用の別 API / overload。既存契約を維持できるが二つの経路の意味・実装重複、利用の見落としを評価。
3. response mapping callback 等で validation 後の限定的な mapping scope を指定する。Context が Mapper を選び、technical Support が Domain に依存しないこと、callback 例外の意味分類、同期 / 非同期の範囲、abort の ownership を評価。
4. より自然な小さな代替案があれば具体例・比較とともに提示する。

現行の Body + traceId の Transport Response は維持。全 Header / native Response、共有 lastResponse / lastTraceId、Domain Entity への metadata injection、original Error の書換え、すべての Domain invariant の Schema への移動を既定解としない。

## 設計・検証論点

- traceId と original cause を同一 response に相関させ、Context Infrastructure 内の再構成失敗まで保持する。Mapping 由来の failure と transport / schema / request / programming failure を機械的に同じ分類にしない。
- 技術的 wrapper を追加する場合、既存 Concrete RepositoryError が意味を正しく変換できる方法を比較する。native RangeError / TypeError の分類をさらに広げない。original Error instance へ遡れること。
- Domain / UseCase / UI の正常 output に transport metadata を混ぜない。Schema input/output、transform、schema 未指定、並行 request、欠落 trace、abort reason を保持する。
- Command の HTTP 2xx 後の validation / reconstruction failure は Server の未保存を保証しない。自動 Retry、再 POST/PUT、Command Completion の変更を行わない。
- 既存 Find の実 HTTP 特性 Test を根拠に、Create 等への影響、複数 Context / Operation を想定した契約の簡潔さ、Caller migration cost を比較する。採用時に初めて必要な恒久 test / architecture evolution / 正式契約を更新する。

## 当初の進行方針

Ne Architect の設計比較と Principal Architect / Owner の合意を先に行う。必要に応じて隔離した小規模実験を行い、未採用案を製品実装へ混入させない。PlanEdit の UI Handoff / 実装の必須前提とはしない。実装を進める場合の順序・範囲は別途合意。羊の独立 Review と Owner 判断まで Draft。

## 2026-12-12 — Owner / Principal Architect の判断

- [Owner との協議による設計方針](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7646590683)
- [暫定比較報告への補足回答](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7646665819)

以下は上記判断を受けた Ne Architect の具体化。上段は経緯として保持し、現在の候補は本節以降を参照する。以前の HttpApiResponse<Data> / HttpApiResponse.map() 案を、そのまま採用するものではない。

### 合意済みの Value Contract

```ts
// src/support/Value/WithMeta.ts（配置候補）
export type WithMeta<Data, Meta> = {
  readonly data: Data
  readonly meta: Meta
}

// src/support/Http/HttpResponseMeta.ts
export interface HttpResponseMeta {
  readonly traceId: TraceId | undefined
}
```

WithMeta は HTTP / Error / Zod / React に依存しない、二つの値を対応付ける type-only Contract。Meta の意味は利用側が所有する。readonly は property の再代入を防ぐ型契約であり deep freeze ではない。Support/Value は汎用 Value Contract の配置候補とし、既存 Object utility と責務を分ける。新しい Wrapper Framework を意味しない。HttpResponseMeta は一つの HTTP Response の検証済み診断 Identity を所有する。traceId の項目は必須で、取得できない場合を undefined で表す。

HttpApiTransportResponse は現行の body: unknown / traceId: TraceId | undefined を維持する。正常 decode と schema validation は別境界なので、形状の対称性だけを理由に Transport を WithMeta へ変更しない。HttpApiResponse<Data> 等の短縮 Alias、WithMeta の HTTP 固有 operation、WithHeader / WithPayload / WithPagination、status / 全 Header / native Response は導入しない。

## 1. 公開 request() 契約の具体案

第一候補は既存 request() 自体の戻り値を変更する案。型推論の既存条件をそのまま内側の Data に移す。

```ts
public async request<
    TRequestSchema extends z.ZodType | undefined = undefined,
    TResponseSchema extends z.ZodType | undefined = undefined,
>(
    request: string,
    options: HttpApiRequestOptions<TRequestSchema, TResponseSchema> = {},
): Promise<WithMeta<
    TResponseSchema extends z.ZodType ? z.output<TResponseSchema> : unknown,
    HttpResponseMeta
>> {
  // 既存 request validation / transport / abort handling は維持。
  // 以下は正常 decode 後の return 部分の概念例。
  const data = parseResponse(response, options.responseSchema) as
      TResponseSchema extends z.ZodType ? z.output<TResponseSchema> : unknown

  return {
    data,
    meta: { traceId: response.traceId },
  }
}
```

Schema 未指定は WithMeta<unknown, HttpResponseMeta>。raw Body identity は response.data で維持する。Schema transform を使う場合は parse output（z.output）を data とし、input へ戻さない。request body の NoInfer<z.input>、parse output の送信、#36 の ApiResponseSchemaContractError と original ZodError identity / trace、非 ZodError の例外の既存契約を維持する。新たな HTTP request / retry はない。metadata 不要の Caller は `const { data } = await apiClient.request(...)` と明示できる。変換を行う場合は下記の Mapping boundary を通す。

固定 main `1384bb647f11638ad5791d4893a741f50814002c` の製品直接 Caller は TravelPlanHttpApi の list / find / create に集中する（GitHub code search と固定 Source の照合）。Provider は Client を生成するだけ。既存 Client unit / type tests は戻り値に依存する。現時点では別 API / overload を互換性目的で維持する費用の方が大きく、旧 Body-only API の選択による trace 消失再発も避けたい。公開 request() の破壊的変更であることは隠さず、全 Caller の同時移行を採用条件とする。外部利用者を持つ公開 Package であるとは確認していない（現行 package.json は private: true）。

## 2. Mapping scope と technical Error の具体案

### 2.1 比較

| 案 | 責務・利点 | 制約 / 判断 |
| --- | --- | --- |
| Context の明示 try/catch | Context が狭い mapping scope を直接所有し、追加 helper 不要 | Find / Create / List で同じ trace/cause 接続が散在。実行前後の境界を誤る危険。型で同期 callback を確認する必要はない |
| HttpResponseMapping.apply(response, mapper) | HTTP Response に対する mapping scope を名前付き概念にし、trace/cause 接続だけを共通化。Context が呼出しと Mapper を選ぶ | 同期型制約・責務の明示が必要。汎用 map / 非同期処理機構にしない。Ne 第一候補 |
| request(..., { mapResponse }) | 1回の呼出しで Domain へ変換 | Client が Mapping timing と callback failure / abort の実行管理まで所有するため見送る |
| WithMeta.map / HttpApiResponse alias | 見かけ上短い | HTTP Error / trace を汎用 Value Contract へ漏らすか、別の意味を持たない型 Alias を作るため見送る |

### 2.2 第一候補（未確定）

`src/support/Http/HttpResponseMapping.ts` に HTTP Response に限定した Named Concept を配置する。apply は mapping の実行と、その同期 throw の相関付けを所有する。DTO から Domain / Summary 等への変換選択・正当性は Context 所有。成功時は Mapped そのもの（新しい WithMeta ではない）を返す。Support は Domain / RepositoryError / UseCaseError に依存しない。

```ts
export const HttpResponseMapping = {

  apply<Data, Mapped>(
      response: WithMeta<Data, HttpResponseMeta>,
      mapper: ((data: NoInfer<Data>) => Mapped) &
          (void extends Mapped
              ? never
              : [Extract<Mapped, PromiseLike<unknown>>] extends [never]
                  ? unknown
                  : never),
  ): Mapped {
    try {
      return mapper(response.data)
    }
    catch (error) {
      throw new ApiResponseMappingError(error, response.meta.traceId)
    }
  },
} as const
```

名称 apply は generic collection map や metadata 保存を伴う汎用 transform ではなく、Response Data の同期変換実行を示す候補。関数の this が必要な Mapper は Context が明示 closure で束縛する。HTTP Request、非同期 I/O、UseCase orchestration、UI Reaction、複数応答の組合せを扱わない。NoInfer によって Data を Mapper から逆推論せず Response から決める。同期制約は §6 の隔離型検証に基づく候補。型注釈による Promise の隠蔽まで完全に検出できる保証はなく、JSDoc と Caller Review も必要。async を実行してから thenable を検出しても既に始まった I/O を取り消せないので runtime に汎用 Promise 検出・キャンセル機構を追加しない。型の複雑さが受入困難なら明示 catch 案へ戻れる。

```ts
// src/support/Http/errors/ApiResponseMappingError.ts
export class ApiResponseMappingError extends ApiError {

  public readonly traceId: TraceId | undefined

  public constructor(cause: unknown, traceId: TraceId | undefined) {
    super('API response mapping failed.', cause)
    this.traceId = traceId
  }
}
```

Mapping stage の technical failure を表すだけで、InvalidResponse を意味しない。元 Error / unknown を cause にそのまま保持し、traceId は同じ Response の meta.traceId。#36 で確認した Node strip-only 互換性のため constructor parameter property を避ける。Error 自身や original cause を mutation せず、Error の message / stack を UI へ公開しない。Request / Schema / Transport failure は apply の外で発生するので Mapping Error に包まない。Errors.extractTraceId / RepositoryError の既存仕組みを利用する。Response header が欠落する場合 Mapping Error 自身の traceId は undefined。original cause が独自に trace を持つ場合、既存 extractTraceId は cause からも探索するため、欠落 Header を復元したものと解釈してはならない。今回 global extraction の変更は提案しない。

## 3. Domain Error の限定変更（未確定）

### 3.1 現行実装で確認した問題

- TravelPlanTitle.parse() は trim 後の長さ違反を native RangeError で通知する。TravelPlanId.parse() も RangeError を使うが Response Schema は既に ID 形式を検証する。
- TravelPlanInvariantError は既に DomainInvariantError を継承し、TravelPlanInvariantErrorCode.InvalidDestinationRegions と code 対応の固定診断文言を所有する。
- TravelPlanRepositoryError.from() は現行で直接の RangeError / DomainInvariantError を一律 InvalidResponse とする。これでは Request 側や programming failure の発生段階を判別できない。
- TravelPlanCreateUseCaseError.from() は直接の RangeError を InvalidTitle とする。実製品で Title.parse を呼ぶのは Create UseCase と TravelPlanMapper（固定 Source / code search）。他の native Error の意味を変えるための全面的な Domain parser 再設計は不要。

### 3.2 比較と推奨

Title 専用 TravelPlanTitleInvariantError を DomainInvariantError の下に置く案は、型による識別と Value Object の所有が明快だが、現状は一つの invariant のために独立 class と分類契約を増やす。既存 TravelPlanInvariantError に InvalidTitleLength code を追加する案は、既存の code / diagnostic message の対応と型階層をそのまま利用できる。Title は TravelPlan Kernel 内の Value Object であり、この段階では既存 class の拡張が自然と判断する。独立 class の採用を否定する一般規則ではない。

第一候補: `TravelPlanInvariantErrorCode.InvalidTitleLength = 'INVALID_TRAVEL_PLAN_TITLE_LENGTH'`（内部 Domain code）。対応文言を invariantMessages に追加し、TravelPlanTitle.parse() の長さ違反のみ `throw new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidTitleLength)` に変更する。既存 trim / 1〜80 / ID / 日付 / Region / highlights の invariant や Schema は変えない。既存固定 code/message contract に合わせるため現行 RangeError の動的な received length 診断は固定文言に変わる候補（安全な Application / UI message は不変）。length 診断が必要なら別途検討し、今回 generic diagnostics object は追加しない。

### 3.3 Concrete Error の分類

TravelPlanRepositoryError.from() に Mapping Error の限定 branch を置く。Mapping Error の **direct cause** が TravelPlanInvariantError かつ既知の InvalidTitleLength / InvalidDestinationRegions の場合だけ InvalidResponse。それ以外の Mapping failure は Unexpected にする。明示した code のみを認識し、cause chain を横断して RangeError / TypeError / DomainInvariantError を探さない。Wrapper 自体を InvalidResponse と同一視しない。既存の schema violation、HTTP status、decode failure、Request validation の分類は維持する。

```ts
if (error instanceof ApiResponseMappingError) {
  const cause = error.cause
  if (cause instanceof TravelPlanInvariantError &&
      (cause.code === TravelPlanInvariantErrorCode.InvalidTitleLength ||
       cause.code === TravelPlanInvariantErrorCode.InvalidDestinationRegions)) {
    return new TravelPlanRepositoryError(
        TravelPlanRepositoryErrorCode.InvalidResponse,
        'The travel plan response could not be reconstructed.',
        error,
    )
  }
  return new TravelPlanRepositoryError(
      TravelPlanRepositoryErrorCode.Unexpected,
      'Unexpected failure in travel plan response mapping.',
      error,
  )
}
```

既存の ApiResponseSchemaContractError branch から直接の RangeError / DomainInvariantError を外すことを提案する（現行の直接 caller は Find / Create の Repository boundary と tests。既知の Domain failure は Mapper scope 内の wrapper で識別する）。これにより stage 不明の生 RangeError / DomainInvariantError は Unexpected となる。これは意図的な既存分類の限定変更であり、承認前に実装しない。TravelPlanId.parse の RangeError は現行 schema で拒否される通常経路を維持する。仮に検証後の不整合や Mapper の programming failure で発生した場合には、Title invariant と誤認しない。

Create UseCase の直接 RangeError → InvalidTitle branch は、直接の TravelPlanInvariantError + InvalidTitleLength の識別へ置き換える。InvalidDestinationRegions の既存 branch は維持。Create の既存 TypeError 入力分類は今回の課題外（拡大しない）。RepositoryError.InvalidResponse は引き続き CreateUnexpected。Find の既存 InvalidResponse → InvalidData はそのまま。既存 Application error code / UI message は変更しない。

| Failure | Repository meaning | Application meaning |
| --- | --- | --- |
| Create 入力 Title invariant | Repository 未呼出し | InvalidTitle |
| Find response の既知 Title / Region invariant | InvalidResponse | InvalidData |
| Create response の既知 Title / Region invariant | InvalidResponse | CreateUnexpected |
| Mapping 中の任意 RangeError / TypeError / Error / unknown | Unexpected | FindUnexpected / CreateUnexpected |
| 既存 Response Schema Failure | InvalidResponse | FindInvalidData / CreateUnexpected |
| Request Schema Failure | InvalidRequest | 既存契約（Create InvalidInformation） |
| Query 中断 | original reason（変換しない） | 中断（failure reaction にしない） |

Cause chain の意図: UiError → Concrete UseCaseError → Concrete RepositoryError → ApiResponseMappingError → original TravelPlanInvariantError（または original programming error）。UiError の cause/trace は現行 Ne 契約どおり。Domain に Response metadata を渡さない。

## 4. Caller 移行案と Cancellation

Find の既存 try/catch 内では request 完了後に signal?.throwIfAborted()、apply、再度 signal?.throwIfAborted() の順とする。catch の最初にも既存どおり throwIfAborted() を置く。abort reason を Mapping / Repository failure に変換しない。Client / Transport の既存 abort 処理は維持し、Mapping 自体に signal / cancellation policy を持たせない。

```ts
// Find: 既存 request の method / schema.refine / signal をそのまま使う。
const response = await this.apiClient.request(
    `/api/travel-plans/${encodeURIComponent(id)}`,
    options,
)
signal?.throwIfAborted()
const plan = HttpResponseMapping.apply(response, TravelPlanMapper.toDomain)
signal?.throwIfAborted()
return plan
```

Create は既存 @RepositoryErrorTranslation と POST / Request Schema を保ち、return HttpResponseMapping.apply(response, TravelPlanMapper.toDomain) とする。Command に signal / retry を追加しない。201 response の後段 failure は Server 側の保存失敗を保証しない。再送は自動では行わない。

List は response.data の nullable endDate を undefined へ投影する既存同期処理を apply の closure に移す（Mapper を独立 class にする必要なし）。Query の中断確認は mapping 前後、必要な catch で original reason を優先し、それ以外は Error をそのまま再throw。List の既存 HTTP / Schema Error 型および Application vocabulary を変更しない。List の Mapping Error 自身には trace があるが、現行 List UseCase は Concrete UseCaseError へ変換せず、UiError.from の generic fallback は trace をコピーしない。この List 固有の UI trace の範囲は今回拡張しない。List の Error を Find 用 Error へ一律変換することも行わない。

metadata を正常な Repository Port / Domain Entity / UseCase Output / UI State へ混入させない。既存 DTO Mapper は response.data だけを受け取る。

## 5. 実装・Test の影響範囲候補（承認後）

| 対象 | 変更候補 |
| --- | --- |
| support/Value/WithMeta.ts（#37 当時） | 新規 type-only Value Contract |
| support/Http/HttpResponseMeta.ts | 新規 HTTP 固有 Meta |
| support/Http/HttpApiClient.ts | request() 正常戻り値のみ WithMeta 化、既存 schema/transport failure と abort 維持 |
| support/Http/HttpResponseMapping.ts / errors/ApiResponseMappingError.ts | 新規同期 mapping scope・technical Error（候補） |
| TravelPlan/domain/errors/TravelPlanInvariantError.ts / domain/value-objects/TravelPlanTitle.ts | code/message と Title の throw 契約の限定変更 |
| TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts / infrastructure/errors/TravelPlanRepositoryError.ts | List/Find/Create 移行、stage-aware mapping failure 分類 |
| TravelPlan/usecases/errors/TravelPlanCreateUseCaseError.ts | Title 入力由来の識別のみ変更 |
| tests/http-api-client.test.mjs / tests/types/HttpApiClient.typecheck.ts | data / meta の正常契約、z.input/output、transform、unknown、readonly、trace 型・欠落 |
| 新規 Mapping unit / type tests | 同期型、元値/原因の identity、同一応答 trace、異種 error/unknown、並行・逆順、mapping 範囲 |
| tests/travel-plan-domain-presentation.test.mjs | Title の RangeError assertion を型・code に変更、ID / 日付の RangeError は保持 |
| tests/travel-plan-create-contracts.test.mjs | 生 RangeError を成功分類する旧 Test を stage 明示の typed invariant に更新し、任意 RangeError / TypeError / Error の Unexpected を追加。Domain 入力と Response 再構成の区別を維持 |
| tests/travel-plan-find.test.mjs / tests/travel-plan-create-flow.test.mjs | #36 特性 Test を望ましい trace 保持契約へ更新、201 reconstruction failure と既存正常/異常回帰・送信回数 |
| tests/travel-plan-http-api.test.mjs / tests/travel-plan-import-boundaries.test.mjs | List の projection / abort / 既存 failure、許可 import graph に technical Mapping Error のみ必要分を追加。Domain / UseCase に Mapping utility / HTTP client / framework runtime を持ち込まない |

既存 tests/types/ErrorTranslationDecorators.typecheck.ts と tests/plan-detail-component.test.mjs は Error.from の利用箇所として確認したが、前者の decorator 契約と後者の503分類は変更不要と見込む。実装時に固定最新 SHA の全 Caller を再確認する。既存 Transport / TraceId / Errors / ApiResponseSchemaContractError、Mapper / DTO Schema、Find/List UseCase、Query / Command Execution、UI、Server API handler、Reference 原本は変更不要を基本とする。

## 6. 隔離した小規模型検証（実施済み）

製品 Source や Branch を変更せず、ローカル Node 22.16.0 / TypeScript 5.8.3 で独立した一時 TypeScript file を作成し、`tsc --noEmit --strict --target ES2017 --lib dom,esnext --module esnext --moduleResolution bundler` を実行した。Repository lock は Node 24.22.3 / TypeScript 5.9.3 / Zod 4.6.7 であり、この実験は locked compiler / 実 Zod / 製品 Runtime の検証ではない。Zod が利用できないため generic request 部分は input/output を持つ構造的 Schema stub で検証した。

最初の Extract<...> のみの候補では通常の Promise return を拒否できたが、unknown / void へ消去された callback を受理した。上記 §2.2 の void extends Mapped 条件を追加した候補は、16件の @ts-expect-error（負例）と正例を含む一時 file の tsc が exit 0 となった。

| 検証 | 結果（隔離 TS 5.8.3） |
| --- | --- |
| Named sync Mapper の Domain 型推論、inline string / array / string or undefined | 受理 |
| async callback、Promise return、PromiseLike return、sync/Promise union | 拒否 |
| Mapper の不適合入力、unknown Data に string Mapper を指定 | 拒否 |
| Wrapper / meta の readonly、必須 traceId、非 branded string | 拒否 |
| declared unknown / void / any return | 拒否 |
| Schema stub の transform 相当 output、Request input、unknown Data、旧 raw DTO 型への代入 | 期待どおり |
| named callback の戻り値を object に widen して Promise を隠す、明示 generic object | 受理（制約） |

型制約は通常の typed synchronous mapper を促すものであり、意図的な型消去・assertion・型定義の誤りまで防ぐ runtime guarantee ではない。型が unknown / void の Mapper は具体的な戻り値型へ絞る。object への widening のような回避を許容する利用契約にはしない。

再現用の要点（完全な製品 Test ではない）:

```ts
const response: WithMeta<{ id: string }, HttpResponseMeta> = {
  data: { id: 'a' },
  meta: { traceId: undefined },
}
const id: string = HttpResponseMapping.apply(response, dto => dto.id)
// @ts-expect-error async
HttpResponseMapping.apply(response, async dto => dto.id)
// @ts-expect-error sync/Promise union
HttpResponseMapping.apply(response, dto => dto.id ? dto.id : Promise.resolve(dto.id))
// @ts-expect-error unknown に消去された return
HttpResponseMapping.apply(response, (dto): unknown => Promise.resolve(dto.id))
const widened = (dto: typeof response.data): object => Promise.resolve(dto.id)
// 型の限界: 宣言が object のため拒否できない。利用契約上は不可。
HttpResponseMapping.apply(response, widened)
```

型の書き味と制約の評価は上記の通り。採用後は lockfile の TypeScript 5.9.3 と実 Zod で恒久 type test を実行し、複雑な conditional が実 Caller の型推論や IDE 可読性を損なわないか確認する。今回製品 Lint / Build / Runtime Test / Browser は実行していない。

## 7. 受入条件・進行

承認後の実装順は (1) WithMeta / HttpResponseMeta / Client と実 Zod 型検証 (2) Mapping scope / Error の unit と型検証 (3) Title invariant と Concrete Error の限定変更、全 Caller を同時移行（破壊的な中間状態を製品 Branch に残さない意味ある Commit 単位を選ぶ） (4) 実 HTTP / decorated Create / Find / List 回帰、Architecture Evolution 更新 (5) 羊の固定 HEAD 独立 Review。Owner の Merge 判断まで Draft。

最低限の恒久 Regression:
- HTTP 200 空白 title、HTTP 201 空白 title、両方の original Domain error identity / cause chain / 同一 response trace、Find InvalidData / CreateUnexpected / 現行 UI 文言。201 については制御 HTTP Server が 1 回受信したことを検証し、Server 保存の有無はその Test の実装に従って区別する。実製品正常 POST/GET の既存回帰も確認。自動 retry なし。
- Title 入力は InvalidTitle、HTTP 送信ゼロ。既知 Region invariant の分類維持。任意 RangeError / TypeError / programming error / unknown は Mapping stage として trace/cause を保持しつつ Unexpected。生 RangeError を Title / Response と決めつけない。
- 既存 schema / request / transport / JSON decode / non-ZodError、transform / unknown Body identity、Response metadata 欠落、複数並行 request 逆順での正常値と Mapping failure の相関、Find/List original abort reason と pre/post mapping check、既存 UI 出力と Command invocation/Completion の不変。
- Mapping は Domain / Application の正常値を metadata なしで返す。新しい HTTP runtime dependency を Domain / UseCase に持ち込まない。

Nu #138 は #36 契約と HTTP AbortSignal の還元 Task。#37 の候補を先取りさせない。採用・実証後に Principal Architect が共通意味契約を Nu へ還元する。PlanEdit / Update をブロックしない。

### 最終判断をお願いする事項

1. request() の直接 WithMeta<SchemaOutput, HttpResponseMeta> 化と全3 Caller 同時移行（別 API / overload なし）。
2. HttpResponseMapping.apply の採用（同期の型制約と限界を含む）または Context の明示 catch。
3. ApiResponseMappingError と direct-cause による Concrete RepositoryError の意味分類。
4. Title 専用 Error class ではなく既存 TravelPlanInvariantErrorCode.InvalidTitleLength の追加、および TravelPlan Repository / Create UseCase の直接 RangeError 分類を限定的に削除すること。既存固定診断文言への変更を含む。
5. List の trace 保持は technical Mapping Error までとし、既存 UI の generic fallback / Error vocabulary は今回変更しないこと。

この更新は設計案と隔離型検証の記録であり、製品実装・採用完了を意味しない。

## 8. 最終設計承認・実装結果（2026-12-12）

[Principal Architect の最終設計判断・実装着手承認](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7646963984) および [確認回答](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7647082916) により §7 の5項目を採用。Owner の実装指示を受けた。以下は #37 の実装された契約と検証結果であり、上段の「候補」「未確定」は当時の設計経緯。

- [WithMeta](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Value/WithMeta.ts) / [HttpResponseMeta](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/HttpResponseMeta.ts): 合意済みの type / interface を導入。HTTP に依存しない汎用 Value Contract と HTTP 固有の Meta を別 File に配置。readonly は deep freeze ではない。
- [HttpApiClient](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/HttpApiClient.ts): request() は直接 WithMeta<SchemaOutput, HttpResponseMeta> を返す。Schema 未指定では WithMeta<unknown, HttpResponseMeta>、data は原 Body identity。NoInfer による request input / parse output の送信と #36 の Schema Error contract を維持。Transport Response、fetch adapter、TraceId、Errors.extractTraceId は変更しない。互換 API、overload、短縮 Alias はなし。
- [HttpResponseMapping](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/HttpResponseMapping.ts) / [ApiResponseMappingError](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/support/Http/errors/ApiResponseMappingError.ts): §2.2 の同期型制約を採用。Mapper の original thrown value を cause にそのまま保持し、同じ Response の traceId を付ける。成功時は Mapped 自体を返す。HTTP 非成功、request/schema failure は Mapping scope の外。非同期 I/O、独自 cancellation、retry は導入しない。
- [TravelPlanInvariantError](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError.ts) / [TravelPlanTitle](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle.ts): InvalidTitleLength code と固定診断文言を採用。trim / 1〜80 の invariant は不変。Title.parse の throw 契約だけを型付き Domain Error に変更。
- [TravelPlanRepositoryError](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError.ts) は Mapping Error の direct cause が TravelPlanInvariantError + InvalidTitleLength / InvalidDestinationRegions の場合だけ InvalidResponse。それ以外の Mapping Error は Unexpected。生 RangeError / DomainInvariantError の一律分類を廃止し、既存 Schema/HTTP/Error code 契約を維持。[TravelPlanCreateUseCaseError](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanCreateUseCaseError.ts) は直接の InvalidTitleLength を InvalidTitle とする。Create 応答不正は従来どおり Unexpected。native TypeError 等の既存入力分類は今回拡張しない。
- [TravelPlanHttpApi](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts) の全3 Caller を移行。Find/List は mapping 前後と catch で signal.reason を優先する。List は technical Mapping Error まで trace を保持し、既存 UseCase / UiError generic fallback は変更しない（UiError への trace 伝播は保証しない）。Create は既存 decorator を維持する。

### 8.1 検証結果と実装上の補正

固定実装 SHA `aec13d614c0a4976ba0308adfd34d7a890a6b739` の [CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48947173736) で Lint / Typecheck / Runtime Tests 320/320（fail 0、skip 0）/ Production Build 成功。[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/150545810697) 成功。#36 の310件から恒久 Test 10件増。locked Node 24.22.3、TypeScript 5.9.3、Zod 4.6.7 を使う既存 CI。型検証は [HttpApiClient](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/types/HttpApiClient.typecheck.ts) / [HttpResponseMapping](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/types/HttpResponseMapping.typecheck.ts) の実 Zod / 実 Mapper に対する正負例。Schema output、unknown Data、readonly、traceId 必須/brand、同期型、async / Promise / PromiseLike / union / unknown / void / any の拒否を確認した。意図的 widening 等の限界は §6 と同じ。

初回 [CI 48946786592](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48946786592) / [48946924301](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48946924301) では List の nested inline mapper が conditional parameter の contextual typing で失敗。型制約を変更せず、`(data: typeof response.data) => data.map(...)` と一箇所の引数型を明示した [df5c413](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/df5c413d5c7d972c6dae17d56902dc6558c93f30)。Named TravelPlanMapper と恒久型 Test は成功している。すべての inline callback が無注釈で推論できるという保証はしない。

次の [CI 48947021508](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48947021508) / [48947088825](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48947088825) では Home selector の静的 import graph が Title の型経由で新しい Domain Error 依存に到達し、旧 allowlist による失敗が発生した。importGraph は type-only import も辿る。既存の純粋 DomainInvariantError / AppError / TraceId / Strings だけを明示許可し、HTTP / Infrastructure / React runtime の制限は維持した [aec13d6](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/aec13d614c0a4976ba0308adfd34d7a890a6b739)。製品 Selector の挙動・Source は変更しない。最終 CI は全件成功。

実 HTTP / unit / component Test の範囲:

- [Find](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/travel-plan-find.test.mjs): #36 の特性 Test を HTTP 200 空白 title → InvalidData、original typed invariant の identity と chain、UiError までの trace 保持へ更新。実 loopback HTTP で任意 RangeError の programming failure は Unexpected、Header 欠落は undefined を確認。Mapper 選択の制御には Test mock を使用。mapping 前後・throw 時の Query 中断は test double で厳密に確認。
- [Create](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/travel-plan-create-flow.test.mjs): 独立 loopback Server の HTTP 201 空白 title → Unexpected、original Error identity、同じ trace、POST 1回。空白入力は InvalidTitle で HTTP 0回。この制御 Server は実製品保存を行わないため、POST 受信回数は Server の保存状態や再送安全を保証しない。既存正常 Create→List→Find / 422 / 実503 / 保存・容量 Test も成功。
- [Mapping](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/http-response-mapping.test.mjs): 同期1回、data / Mapped identity、元 Error/unknown の保持、Response trace と cause fallback の区別。 [HTTP Client](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/http-api-client.test.mjs): 正常応答の並行逆順と各 Mapping failure の trace 相関、#36 の Schema / transport / request / abort 契約維持。
- [Concrete Error](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/travel-plan-create-contracts.test.mjs): Title/Region、direct cause の既知 code、任意 RangeError / TypeError / nested error / unknown の Unexpected、生 RangeError の分類限定。
- [List](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/aec13d614c0a4976ba0308adfd34d7a890a6b739/tests/travel-plan-http-api.test.mjs): nullable projection、technical trace、既存 UI fallback、mapping 前後の original abort reason。UI generic fallback の trace は undefined のまま。
- 既存 React Component / Query / Command / Server ingress / import boundary / Production Build の回帰。製品コードと Test の差分は確認したが、直接 Git checkout による git diff --check と IntelliJ CLI の整形、修正後の新規 Chrome / Safari / Firefox / Touch / Pen / Screen Reader 検証は実施していない。独立 Review で HTTP Boundary の Browser 回帰を確認する。

## 9. Nu への還元と独立 Review

[Architecture Evolution](../architecture-evolution/http-response-traceability.md) に #36 の歴史記録と #37 の採用契約を分離して追記。Nu #138 には #37 を先取りさせず、確定した WithMeta / HttpResponseMeta、request() の正常結果、Mapping / Error 分類、typed Title invariant の限定移行を独立 Task として Principal Architect に還元する。Adapter の実装と Query cancellation の Nu 固有の適応は別途確認する。Nu Repository / PlanEdit / Query・Command Execution / UI / Server handler の変更は行わない。

#37 は羊の固定 HEAD 独立 Review と Owner の Merge 判断まで Draft。上記 CI は実装 SHA の証拠であり、文書追加後の最終 HEAD の Check は PR の Checks で確認する。

## 10. 後続修正 — Envelope 配置の確定（2026-12-12）

[Owner / Principal Architect の追加判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/37#issuecomment-7649169476) により、現行配置を [src/support/Envelope/WithMeta.ts](../../src/support/Envelope/WithMeta.ts) とする。Envelope は Data と同じ値に対応する付随情報を関連付ける HTTP-independent な構造的 Concept。Meta の具体的な意味と所有は利用側に残す。#37 当時の Value 配置案・固定 Source link は歴史記録として保持する。

型名、型引数、readonly data/meta、HTTP / Mapping / Error の意味契約は不変。旧 path の re-export は設けない。将来の PaginationMeta 等との組合せは検討候補に留め、今回新規 Wrapper / Meta は導入しない。Nu #141 への還元も Envelope を採用する。PlanEdit の進行は変更しない。

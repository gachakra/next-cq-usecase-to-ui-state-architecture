# TravelPlan Create — 移植記録

移植元 Nu: [b6130c8b92022d761fcb1e62ae4d5915b266cd0b](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/tree/b6130c8b92022d761fcb1e62ae4d5915b266cd0b)。以下は段階ごとの変更記録であり、未実装の契約を確定する Specification ではない。

## 第1段階: Framework-independent な値・Form

### Direct Port

次のパスは Nu の app/ 以下と Ne の src/ 以下が対応する。import alias の ~ → @ の置換以外は元実装を維持した。

- framework/cq-execution/usecases/CommandUseCase.ts
- framework/cq-execution/shared/ExecutionStatus.ts
- framework/error/AppError.ts
- contexts/TravelPlanner/shared/errors/DomainInvariantError.ts
- contexts/TravelPlanner/kernel/Place/domain/ids/RegionId.ts
- contexts/TravelPlanner/kernel/Place/domain/entities/Region.ts
- contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId.ts
- contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle.ts
- contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanContent.ts
- contexts/TravelPlanner/kernel/TravelPlan/domain/statuses/TravelPlanTemporalStatus.ts
- contexts/TravelPlanner/kernel/TravelPlan/presentation/converters/formatDestinationRegions.ts
- support/DateTime/DateTimes.ts, YmdFormat.ts
- support/String/Strings.ts
- support/Uuid/Uuids.ts
- support/Tracing/TraceId.ts

UUID v7 検証には Nu と同じ uuid 14.0.3 を直接依存として追加。Nu lockfile の同じ package entry を Ne lockfile に反映した。npm による解決・install は CI で確認する必要がある。

### Scope Reduction

以下の path は contexts/TravelPlanner/kernel/TravelPlan/ 相対。Visit の保存・取得を active contract に含めず、既存 Ne の Summary / visitNames を変更しない。

| Concept / source path | コメント保持 | 削除 / 見送り |
| --- | --- | --- |
| domain/entities/TravelPlan.ts | visits field、copy の復元位置、親 ID 一致・Spot ID・Place / Visit ID 一意性の復元条件（短い注記） | 長い無効化ブロック・assertValidVisitPlaces の本体は固定元から再取得。createWithPlaces（独立した関連取得）、Visit / PlaceId imports |
| domain/errors/TravelPlanInvariantError.ts | Entity 側の参照箇所に復元候補を保持 | Visit 固有 code / message は現行 union から除外 |
| usecases/dto/TravelPlanInput.ts | placeIdsToVisit field | PlaceId import、Visit 固有 JSDoc |
| presentation/view-models/TravelPlanContentForm.ts | visits field / 初期化 / fromPlan / toInput の Visit mapping | toUpdateInput、Update / Visit imports。日付操作の Vue 固有 timing 説明は入力更新後へ適応 |
| presentation/validations/TravelPlanContentFormValidation.ts | Visit 重複判定 | 現行 validity に Visit を要求しない |

Visit 専用 Entity / ID / Mapper、Edit / Detail / Budgeting 固有ファイルは今回移植しない。fromPlan は純粋な Domain → Form 変換として維持し、Edit Page や更新操作を導入する意味ではない。後続の復元時には上記コメントの処理だけでなく必要な型・Error code・依存先を固定元から再評価する。

### Test adaptation

Ne の tests/travel-plan-domain-presentation.test.mjs は、以下の Nu Test の関連 runtime assertion を node:test / assert に適応したもの。Vitest / Vue / H3 を導入しない。

- tests/contexts/TravelPlanDomain.test.ts: 行き先、invariant、copy、description presence。Visit / createWithPlaces は対象外。
- tests/contexts/TravelPlanPresentation.test.ts: Form validity、初期 title、独立配列、任意日、明示的日付調整、fromPlan。toUpdateInput / Rename は対象外。
- tests/contexts/TravelPlanStatus.test.ts: Temporal の全9日付ケース。Archive 集約は対象外。
- tests/contexts/Place.test.ts: Region 順序・名称。Spot persistence / HTTP は対象外。
- tests/support/DateTimes.test.ts: 暦日の形式・実在性、UTC parse / difference、timezone formatter の runtime assertion。TS の型拒否 assertion は下記中間 Review 対応で追加。
- tests/support/UuidAndStringValidation.test.ts: UUID v7 と TravelPlanId、文字列長。Visit / CostEstimate / Place の ID は対象外。

Node Test の alias 解決のみ harness で適応する。独立 Review / CI / 実ブラウザ結果はこの記録とは別に報告する。

### 現段階で変更しないもの

TravelPlanSummary / list Query / HTTP GET / Fake / Fixture / Home / PlanList、ready の表示契約。TemporalStatus の移植は純粋分類機構に限り、ready 廃止や既存画面の製品仕様変更を確定しない。Application Create UseCase、Repository.create、HTTP Schema / Mapper / Error translation の接続、CommandExecution / Watcher、POST / Create UI は後続段階。Reference package の正式移送も未実施。

## 第2段階: Error / Transport の純粋契約

### Direct Port / Scope Reduction / Adaptation

| Nu source path（app/ → src/、server/ → src/server/） | 移植・変更理由 |
| --- | --- |
| framework/error/UseCaseError.ts, UseCaseErrorOptions.ts, RepositoryError.ts | alias のみ変更、code / userMessage / cause / traceId の契約維持 |
| framework/error/internal/ErrorTranslation.ts, UseCaseErrorTranslation.ts, RepositoryErrorTranslation.ts | alias のみ変更。標準 decorator の機械的変換責務を維持。Next/SWC で decorated class を実行する検証は後続 |
| support/Error/Errors.ts, support/Http/HttpStatus.ts, support/Http/errors/{ApiError,HttpApiError,ApiRequestSchemaContractError,ApiResponseSchemaContractError}.ts | 元実装を維持（alias のみ変更）。technical failure と AppError を分離 |
| support/Object/Objects.ts | 当初 isRecord のみ移植。Principal Architect 中間 Review に従いファイル全体を復元（下記参照） |
| framework/error/UiError.ts | Nuxt/H3 payload 再構成の分岐を除外。同一 runtime の UseCaseError と安全な fallback を維持 |
| TravelPlan/infrastructure/errors/TravelPlanRepositoryError.ts | Visit / NotFound / Conflict（未導入操作）固有分岐を除外。422、5xx、request/response contract、Domain 再構成 failure と cause を維持 |
| TravelPlan/usecases/errors/TravelPlanCreateUseCaseError.ts, TravelPlanUseCaseErrorDefinitions.ts | Visit / 他操作固有分岐・定義を除外。一般入力拒否文言は先の Principal 指示の Plan 本体向け文言を採用 |
| TravelPlan/infrastructure/schemas/{DestinationRegionIdsSchema,TravelPlanDateSchema,TravelPlanCreateRequestSchema,TravelPlanResponseSchema}.ts | Nu の snake_case、strict、required nullable end_date、optional description、地域と日付の検証を維持。Visit field は有効 schema から除外（復元箇所をコメント） |
| TravelPlan/infrastructure/mappers/TravelPlanMapper.ts | toCreateRequest / toDomain を維持し Visit mapping をコメント保持。Find / Rename / Update mapping は見送り。validation timing は Ne HTTP adapter に接続予定 |
| server/contexts/TravelPlanner/persistence/StoredRegionId.ts, http/schemas/{RegionIdSchema,DestinationRegionIdsSchema,TravelPlanDateSchema,TravelPlanIdSchema}.ts | 無変更移植。Server は Client Domain / Schema に依存しない |
| server/contexts/TravelPlanner/http/schemas/{TravelPlanCreateRequestSchema,TravelPlanResponseSchema}.ts | Visit field を除外（復元箇所をコメント）。Server ingress の trim と authoritative schema を維持 |

TravelPlan/ の相対パスは contexts/TravelPlanner/kernel/TravelPlan/ 配下を指す。Nu と Ne の lockfile に既に同一 version / integrity の Zod 4.6.7 が存在していたため、Ne では direct runtime dependency (^4.6.7) に変更した。既存 lock entry の dev flag のみを削除した。

### Test adaptation

tests/travel-plan-create-contracts.test.mjs: Nu の tests/contexts/TravelPlanHttpApi.test.ts、TravelPlanHttpContracts.test.ts、TravelPlanWriteErrors.test.ts のうち Create に対応する純粋 contract / Error assertion を Node Test へ適応。Client/Server schema の日付範囲・strict・ID・null/presence、Mapper の copy、Error code/cause/trace/安全な文言を確認する。Decorator wrapper の同期/非同期挙動、trace 循環防止も確認する。実 HTTP POST / 201 / 422 / 保存結果・Repository transport invocation・Next の decorator compile/runtime は未接続であり、これらの実 HTTP / UseCase 検証を代替しない。

既存 GET / TravelPlanSummary / Fake / Fixture / ready / Home / PlanList には未変更。CommandExecution、Create UseCase の DI と Repository.create、Route Handler / Persistence、UI は次の接続段階。Nu の canonical Create response と Ne の既存 Summary read contract は別概念とし、次段階で optional endDate / 新規 Plan の一覧 projection / 既存 ID と visitNames の扱いを決定する。

## 中間 Review 対応（2026-12-08）

[Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/30#pullrequestreview-6240183520) 対象 HEAD: 4e2975301ccb3856c0cf70f90dc9902aac362962。

- P2: Nu tests/types の TravelPlanContent / TravelPlanId / TravelPlanInput / TravelPlanStatus / ErrorTranslationDecorators.typecheck.ts と tests/support/DateTimes.test.ts の型拒否 assertion を Ne tests/types/ に適応した。現行 Scope の branded ID/title、必須 endDate、内部 null 拒否、Region、Temporal literal と operation、日付形式、Decorator の converter 境界と標準 Method Decorator の型を検証する。Visit / Update / Archive / ReadPort 固有 assertion は見送り。既存 tsconfig の **/*.ts と npm run typecheck の対象（実行時 test ではない）。
- P3: ErrorTranslation の未使用 context 引数を除去し、直接呼び出す runtime Test を追随させた。標準 Decorator としての型検証を追加。実際の Next/SWC 実行は接続時に確認する。
- P3: TravelPlan の長い無効化コードは復元条件と固定出典の注記に縮約。型・copy の復元位置は保持。Form / Input / Mapper の短いコメントは維持する。元コードの物理保持を優先することが研究目的ではない。

### 後続接続時の確認（未確定・未検証）

- 実際に decorate した UseCase / Repository を Next/SWC 上で実行し、送信前拒否 / HTTP 422 / 503 / 不正成功応答の区別、cause / traceId / UI 文言を確認する。Server traceId の取得元を明示し、内部 cause/message を HTTP に serialize しない。
- Create 201 は ingress と保存値で日付順を保証する。汎用 Response Schema / Mapper の逆順読取許容（Nu と同じ）は変更しない。異常な Create 成功応答を拒否する必要性は Create 固有契約として検討する。
- POST→GET、JSON presence（end_date:null、description の省略/null/文字列）、拒否時の保存値不変、UUID v7 と既存 sample ID / visitNames の共存、未定帰着日の Home/List を検証する。

### Architecture 研究候補（採用決定ではない）

- Nu 由来の素の RangeError / TypeError の意味分類は、発生箇所によっては予期しない例外を入力不正や応答不正に誤分類し得る。現行の移植契約は維持し、接続時に狭い catch・typed error・Decorator の比較を行う。Nu への還元候補とする。
- Form / Client DTO / Server DTO の共通入力ケース（9地域、UUID version/variant、暦日の境界、JSON presence）を比較し、独立した境界の意図的な差も記録する。
- Errors.extractMessage と今回未使用の HTTP status は直接移植の比較対象として保持しているが、現時点で実使用済みとみなさない。接続後に採用範囲を再評価する。

### 中間再 Review 対応（2026-12-08）

`cf0e71435bc1b756bb7cf9ef3cb639e5feec6016` の再 Review で、未使用 context 引数の削除により getter / setter まで適用可能になったことが判明した。Nu の ClassMethodDecoratorContext 制約を復元し、意図的に未使用の引数だけを理由付きの局所 ESLint 例外とする。Repository 全体の Lint Policy は変更しない。両公開 Decorator の getter / setter 拒否を型テストに追加し、直接呼出 Test も元の引数形状へ戻す。未使用という理由だけで型契約を削減しない。実 Next/SWC 接続検証は引き続き後続の対象とする。

## Principal Architect 中間 Checkpoint（2026-12-08）

[確認コメント](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/30#issuecomment-7519365146) / Reviewed Ne HEAD c4baec4dd6dc9f4d88fa0eb07e35bb40debf0396。Architecture Checkpoint 通過。最終 Review / Merge 承認ではない。

- P3: Nu b6130c8 の app/support/Object/Objects.ts をファイル全体で直接移植。isRecord、mapOwnProperties と関連型・JSDoc を変更しない（下記の局所 Lint 適応のみ）。現 Create の利用箇所を捏造しない。既に採用した coherent Support Concept の API は現時点の未使用のみを理由に縮小しない。独立した未導入 Concept まで無条件に移植するわけではない。
- tests/objects.test.mjs: Nu tests/support/Objects.test.ts の全12ケースを Node Test へ適応。null prototype を含めた strict equality、property presence、継承、symbol / numeric / non-enumerable key、getter、this、failure identity を検証。追加2ケースで未読 mapper / 非関数拒否と処理順を検証。
- tests/types/Objects.typecheck.ts: Nu 同名ファイルの assertion を維持。CostEstimateChanges / Money / Visit ID は同等の test-local structural fixture（Visit ID の nominal 制約を含む）で代替し対象外 Kernel を導入しない。既存 typecheck の対象。
- P3: tests/error-utilities.test.mjs に Nu tests/support/ErrorUtilities.test.ts の純粋 assertion 6ケースを移植。TraceId、Strings、Errors、Objects.isRecord。isRecord は plain object 限定ではなく、null / Array を除く object という契約を追加ケースでも固定する。ofetch/H3/Logger のテストは対象外。

後続の比較候補は実装計画に追記する。現行 Error 分類・Decorator、Query cancellation、ready 表示を今回変更しない。Principal Architect の判定を独立最終 Review や Owner の Merge 承認と混同しない。

### Ne Lint への適応

完全一致の初回移植では Next.js CI の ESLint が `keyof Object` を no-wrapper-object-types で拒否した。ここで `Object` は wrapper を値の型として採用する意図ではなく Object.prototype の標準 member の key 集合を抽出するための型であり、`keyof object` への置換は意味を失う。型定義・実行コードを変更せず該当行のみ理由付き ESLint 例外とした。型テストの未マップ key 拒否 assertion は `void` を付け、no-unused-expressions 警告を解消する。Repository 全体の Lint Policy は変更しない。


## #31 — Application / HTTP 接続（2026-12-09）

固定 Nu b6130c8、Ne #30 統合済みの基盤を再利用。CommandExecution の Runtime 実装は中間承認 HEAD 14e491f のまま。

| 対象 | 分類・変更理由 |
| --- | --- |
| app/support/Http/HttpMethod.ts, HttpErrors.ts | Direct Port。alias 以外を維持 |
| app/support/Http/HttpApiClient.ts | Direct Port + Ne 整合。generic / NoInfer / parse output / Error translation / JSDoc を維持。optional AbortSignal を public request / transport に通す。中断は HTTP failure に正規化せず reason を保持 |
| src/support/Http/createFetchTransport.ts | Framework Adaptation。native fetch、no-store、JSON、非成功 status、x-trace-id、通信中断、再試行なし。2xx 不正 JSON は HTTP transport failure（status/cause/trace 保持） |
| TravelPlanCreateUseCase | Nu 本体と Decorator を移植。Visit 入力分離と検証をコメント保持、repository.create の Visit 引数を除外。React DI の mount scope を既存 List Hook と揃える |
| TravelPlanRepository / TravelPlanHttpApi | Create の canonical Content / Output、Nu の create method / decorator を維持。GET は既存 Summary projection を新しい Client に接続、Zod を境界で適用。GET の非中断 technical failure は ApiError に包み、元値は cause に保持。中断理由の identity は変更しない |
| Server Store / POST | Nu の ID 発行、同期的な一レコード確定、copy、presence を移植・適応。Visit / Detail / Edit は除外。Ne の固定表示 Fixture と新規 canonical 保存レコードは別管理 |
| Summary / Home / PlanCard | Ne 整合。既存 GET の camelCase 表現を維持して endDate required nullable → 内部 own undefined。canonical Create の end_date 契約は変更しない。TemporalStatus.from を利用し、期間内は確定帰着日順・未定は末尾（同値取得順）、予定は取得順。ready と visitNames は既存意味を維持、新規は下書き・Visit 未実装の空配列。既存 sample-* ID を canonical ID に parse せず、Summary の表示用 identity としてのみ維持 |
| Fake | 既存 Read Scenario を維持。create は明示的に拒否し通常 API への fallback を禁止。Create 用 Test Route は未導入 |

### Sample Persistence の制約

技術上限の暫定案は新規100件 / 作成から1時間 / JSON request 64 KiB（実 stream bytes）。不正 JSON 400、入力契約違反 422、サイズ超過 413、容量満杯 503。期限内レコードの eviction なし、期限切れは list/create 時に整理。固定5件は容量・期限対象外。同一 module instance でのみ共有、HMR / restart / process / worker / serverless instance を跨ぐ永続性や read-after-write は保証しない。全利用者に表示される公開 Demo であり、個人情報を入力する用途ではない。公開 Create UI の導入時はその旨と制約を表示するか、公開環境の提供条件を Owner と協議する。認証・ユーザー分離・rate limit・DB は今回導入しない。サイズ・件数・寿命は業務 invariant ではなく技術的保護の暫定値、Principal Architect の確認対象。

### 検証・還元

Nu tests/support/HttpApiClient.test.ts の8ケースを Node Test へ移植、Abort / native fetch / 型検証を追加。Node strip-only は parameter property と decorator を扱えないため、Next 付属 SWC を使う test loader に適応。既存 Fake の JSON import attribute は native loader で保持する。tests/travel-plan-create-flow.test.mjs は Nu CreateListFlow の今回該当する入力・presence・並行 POST・拒否・copy assertion を実 Route Handler / loopback HTTP / native fetch / React DI / SWC-decorated method で検証する。Find/Rename/Update/Visit、Nu 固定 seed ID / canonical list の assertion は Ne の対象外契約として見送り。GET の既存回帰・Abort / Stale suppression は維持する。

Nu への還元候補: optional AbortSignal の transport までの伝播と cancellation reason の保持。成功応答の schema 違反は元 ZodError を保持するが、現行 transport の戻り値は unknown body のみで成功 response の header trace は Client へ渡らない。非成功 HTTP / 不正 JSON の trace は保持。成功 schema failure の trace 相関が必要なら response metadata contract を別途検討する。既存の汎用 Response Schema の日付順許容と RangeError / TypeError の意味分類は今回再設計していない。Create UI / RegionOption / URL 処理 / 正式 Handoff / Browser 検証は後続段階。実行検証結果は固定 HEAD の CI で確認する。


### Next 標準 Decorator の build adaptation（試行結果・未解決）

HEAD 868d0de の Next CI は Lint / Typecheck / 235 Runtime Test を通過したが、Production Build は Home の prerender で `An element descriptor's .kind property must be either "method" or "field", but a decorator created an element descriptor with .kind "undefined"` により失敗した。Test loader の SWC 2022-03 transform と Next 16.4.6 の既定 Turbopack transform は等価ではない。固定 Next source の transform_options.rs は experimentalDecorators による Legacy / Ecma の選択のみを確認でき、公開 config で proposal version を指定する契約は確認できなかった。

比較候補: Legacy へ変更（標準 Method Decorator の型契約が変わるため不採用）、Application の明示 catch へ変更（Nu の直接移植から外れる）、全体 Babel / webpack 化（影響が広い）、対象 module のみに標準 SWC transform を適用（今回の限定案）。Turbopack の公開 rules API で Create UseCase と HTTP Repository の2ファイルだけを Next 付属 SWC の 2022-03 で事前変換する。runtime 実装、Decorator の型、tsconfig、依存 Package は変更しない。内部 SWC API への build 依存と将来の Next 更新時の検証が必要であり、恒久採用ではなく Principal Architect 確認対象。実際の Production Build と既存 Tests で検証した。


限定 loader を試した HEAD f11f951 の [CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48110845407) は install / Lint / Typecheck / Runtime Tests 235件成功、Production Build は同一の prerender error で失敗した。限定 loader が期待した変換経路に作用したとは確認できない。失敗した build 設定と loader は後続 commit で撤回し、Next の既定 build 設定に復元する。TypeScript の標準 Method Decorator 型・元実装・実 Decorator 適用は保持する。CI は green ではなく、Create UI 着手前の blocker とする。Next 16.4.6 の通常 compiler 経路を再現する最小例、限定 pretransform が適用されるかの検証、明示 catch / 同一 translator の呼出方式との比較を Principal Architect に提示する。Legacy decorator 化、全体 bundler 変更、型契約削除、CI build の省略は行わない。

### 今回の中間検証結果

HEAD 868d0de および f11f951 の CI log にて実 loopback HTTP + SWC 2022-03 の Application 経路を含む235 runtime tests が全成功（fail/skip なし）。以前の失敗は Node strip-only の parameter property、SWC loader の JSON import attribute、loopback bridge の connection reuse（ECONNRESET、connection: close 後の再実行成功）。修正は test harness に閉じ、Production の retry は追加していない。実 Next production prerender の失敗を単体 SWC 成功で隠さない。最新の通常 build 設定での再検証は CI を参照する。Next production HTTP / browser は未確認。正式 Handoff / UI 着手 / 独立 Review / Merge は保留。


## #31 — Principal Architect 中間 Review / Decorator 最小再現（2026-12-09）

[Principal Architect の指摘](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#issuecomment-7524695264) に対し、業務コードとは独立した最小再現を実施した。Nu の Error Translation、Method 限定型、Application / Repository の責務、CommandExecution の実装は変更しない。

### P3 の補完

[e86b88f](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/e86b88f0a1a818d6c86f751881dffc1b3b1c7a49) にて帰着日確定・description・順序付き複数 Highlight の canonical Create result / 保存値 / GET Summary の実 HTTP assertion と、Create UseCase を起点とした import graph の回帰検証を追加。後者は具体的な DI / Domain / Application Error / technical Error 契約への依存を許容し、具象 HTTP adapter、fetch、Server、UI、Execution への逆依存を許可しない。[CI 48126315385](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48126315385) は Lint / Typecheck / Runtime Test 237件成功、既知の Production Build blocker は継続。

### 最小再現の方法と観測結果

現行 lockfile の Node 24.22.3 / Next 16.4.6 / TypeScript 5.9.3 を使用。Application と独立した単純な Class Method Decorator を隔離した Next App で実行。第一・第二引数の typeof / kind、生成 chunk にある helper の痕跡を観測した。二回目は wrapper が実際に呼ばれ、receiver と戻り値が保持されつつ接尾辞が追加されることまで assertion とした。

| 経路 | 観測 |
| --- | --- |
| TypeScript emit | __esDecorate。function + context(kind=method)。wrapper/result 成功 |
| Next 付属 SWC 2022-03 | _apply_decs_2203_r。function + context。wrapper/result 成功 |
| Next 付属 SWC 2023-11 | _apply_decs_2311。function + context。wrapper/result 成功 |
| Next 付属 SWC default (legacyDecorator:false) | _decorate。object + string を観測。初回の同値 result だけでは wrapper 未実行を見逃した。接尾辞付きの assertion では mismatch を検出。Turbopack の実引数とは同一とみなさない |
| 既定 Turbopack / Server Component | object(kind=method) + undefined。旧 element descriptor helper のエラー。page data/config 収集段階で失敗 |
| 既定 Turbopack / Client Component | 同じ引数とエラーで prerender 失敗。client chunk と SSR chunk に旧 helper のエラー文言を確認。実 browser 実行は未検証 |
| 既定 webpack / Server Component | @ の構文解析で失敗。全体 bundler 切替だけでは解決しない |
| tsc 事前変換 JS + 既定 Turbopack | Server / Client Component の prerender 成功。wrapper / result 成功 |
| 限定 SWC loader / project-relative rule src/probe.ts | marker なし、旧引数とエラーで失敗。隔離 app では期待した rule が作用した証拠なし |
| 限定 SWC loader / basename rule probe.ts | loader 呼出と生成 marker、function + context、wrapper / result 成功。Client Component の prerender と browser 向け chunk 生成成功 |

証拠: [初回比較 CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48126768587)（HEAD 6ccb347a0612b2795908db80d142b95beb46d657）、[wrapper / loader 比較 CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48127241231)（HEAD 95463784a0694b4113fb6b72275559756520ffde）。両方とも Lint / Typecheck / Test 238件（通常237件 + 一時診断1件）成功。元 Application の通常 Production Build は依然失敗しており、診断 runner の成功を製品 Build の成功とみなさない。診断 script の初回 Lint は Next の予約名 module への代入で失敗し、6ccb347 で修正した。

Next v16.4.6 の [transform options](https://github.com/vercel/next.js/blob/v16.4.6/crates/next-core/src/transform_options.rs) は Legacy / Ecma を区別するが、[Turbopack 実 transform](https://github.com/vercel/next.js/blob/v16.4.6/turbopack/crates/turbopack-ecmascript/src/transform/mod.rs#L398-L413) では is_ecma を使わず decorators(Config) を呼ぶ。生成 chunk のエラー文言と runtime の descriptor object + undefined の観測から、現行 TypeScript Method Decorator の value/context → replacement method 契約に対し、旧 element descriptor の calling convention / return contract を適用していることが blocker と判断する。提案世代の厳密な版名は固定 crate の実装照合なしに断定しない。既知 Issue #81667（AutoAccessor 等）や #78782（legacy 設定継承）は異なる再現条件であり、今回と同一の未修正 Issue とは扱わない。

### 前回の限定 Loader と今後の選択肢

前回の本体 loader 試行 f11f951 は path rule が実際に作用したことを記録していなかった。今回の隔離 app は親 repo 配下で依存を解決しており、Turbopack の root / project-relative path が本体と完全に同条件とは限らない。したがって前回の失敗原因が同じ path mismatch とまでは断定しない。ただし basename rule で実際に変換・wrapper が実行されたことは有力な解決案。

1. **限定 Compiler 適応案**: 現行の二つの decorated source (TravelPlanHttpApi.ts / useTravelPlanCreateUseCase.ts) のみに、ファイル名 rule と必要なら正確な path condition を指定し、標準 Method Decorator の SWC 2022-03 事前変換を行う。実 repo で適用ファイル・server/client chunk・本番 Build・実 HTTP/Browser を確認する。Next の内部 SWC API 依存、source map、対象追加時の規則、Next 更新時の再検証コストを伴う。最小再現成功は本体への採用判断ではない。
2. **事前コンパイル済み JS**: TypeScript emit 済み module が同じ Turbopack で成立した。将来ライブラリ化する際の有力候補。現段階では build 出力管理・型宣言・module resolution の新たな契約が必要となるため、直ちに全 Application へ導入しない。
3. **明示 catch**: 既存 Concrete Error.from(error) と return await を各 boundary で用い、意味契約を保つ。Compiler の特殊設定が不要。標準 Decorator 自体と型負例を削除せず、Ne の実行経路だけを適応する比較案。Nu と実装表現の差を記録する。未採用。

Ne としては 1 を本体で限定的に検証する価値があると考えるが、保守上のコストを含め Principal Architect と採否を協議する。今回の調査では既定 next.config / tsconfig / package / CI workflow を変更せず、診断用の一時 test entry を撤去した。再現 script は `node scripts/diagnostics/standard-method-decorator-probe.mjs`、loader 比較は `node scripts/diagnostics/standard-method-decorator-probe.mjs --loader-comparison`。実行時には parent repo の lockfile に従い npm ci を行い、固定 Node を使用する。隔離 fixture は自動削除する。CI が red のままであること、実 Browser 未検証、実 repo への loader 採用未決定を明示する。

### 後続の設計確認

Sample Store の expiry は lazy prune であり、時間経過時の物理削除を保証しない。公開 write の可否・利用者分離のない共有表示・容量占有への対策は Owner と別途協議し、公開 Deploy の可否を UI 注意文のみで判断しない。413 は transport 上限とユーザー修正可能な入力問題として区別する feedback 候補、server 500 の診断は redaction / observability 候補。AbortSignal / success response metadata / Compiler 互換性の Nu 還元は観測と採用判断を区別し、Nu #105 等の変更は別途扱う。Create UI、正式 Handoff、羊の独立 Review、Merge は引き続き保留。


## #31 — 限定 Compiler 適応の本体実験（2026-12-09）

[Principal Architect の限定検証許可](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#issuecomment-7526687807) に従い、標準 Method Decorator の型・Runtime・Error 意味契約を変更せず本体で再検証した。恒久採用は未承認。

### 本体での限定適用

[55ffd50](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/55ffd5007c4df5e709877fc6af43b9c6552d7e58) の実験は `next.config.ts` の basename rule と、対象 source path に一致する condition を併用し、さらに loader の resourcePath guard で対象2ファイル以外を拒否する。Next 付属 SWC の標準 2022-03 transform、ESM output、sourceMaps を使用。Next / TypeScript / dependencies / tsconfig / 既定 Turbopack / Application / CommandExecution / Error Translation / CI workflow は変更しない。[通常 CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48129966575) は Install / Lint / Typecheck / Runtime Test 237件 / Production Build の全項目成功。これは最小再現ではなく本体の通常 build。

### 実 Next / Browser の検証

[診断 runner の固定 source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/a6561d8a4b42e97ec2567bdd084f7334107ba72b/scripts/diagnostics/application-decorator-probe.mjs) は fresh CI checkout に一時的な Client Component の診断 route と同名の対象外 module を生成し、実 Next production build/start および dev を loopback に限定して起動する。実 Chrome の CDP で hydration 後の button click から、既存 React DI / 実 UseCase / HTTP Repository / native fetch を実行した。診断 route は終了時に削除する。初回 [CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48130361192) では production loader/map/SSR・static chunk/実 HTTP まで成功したが、初回 navigation 中の CDP evaluation failure で停止。Application failure の証拠ではない。browser context の準備待ちを a6561d8 で修正し、[再検証 CI](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48130630910) が全項目成功した（通常237件 + 診断1件、fail/skip なし、診断終了後の通常 build も成功）。

| 検証 | 観測結果 |
| --- | --- |
| Loader の適用対象 | production/development 両 log に対象2ファイルの適用、標準 Helper、nonempty source map |
| 同名の対象外 module | 診断 route の通常 TS module が正常 import され、loader の対象外 guard に抵触しない。診断の実行結果も成功 |
| SSR / prerender / browser chunk | production build 成功、実 UseCase を含む server/static chunk を確認。実 Chrome でも hydrated click 成功 |
| 実 Next server | production/dev 両方で Home 200、POST 201 + canonical UUID v7、422 + trace header、GET の新規 plan を確認 |
| 実 decorated Method | production/dev 両方で React DI → UseCase → Repository → 実 POST → GET。trim された title、id、endDate、順序付き highlights を検証（receiver / arguments / result） |
| Error contract | production/dev 両方で title failure を Concrete UseCaseError + original RangeError に変換、実 HTTP 422 を RepositoryError → UseCaseError に変換し status/trace/UI-safe message を保持、synthetic async network rejection の original Error instance を cause chain 内で保持 |
| Toolchain | Lint / Typecheck / 既存 runtime・型 test / import 解決 / 通常 Build 成功。SWC map 生成と loader callback への引渡しを確認。最終 bundler map の合成精度、DevTools/stack の original TypeScript 行番号への対応は未検証 |
| 範囲外 | Create UI の実製品経路、全 browser/OS、開発 HMR の decorator 更新挙動、将来 Next version、完全な source-map/stack 検証は未確認 |

比較診断の test entry / runner と build log marker は本 commit で撤去する。上記固定 SHA と CI log を再現証拠として保持する。診断用公開 route / product test route は追加しない。通常 build が成立する2ファイル限定 Loader は、Principal Architect が差分を評価できるよう実験状態で残す（恒久採用ではない）。

### 採否・保守性

- 直接移植した Nu の source / 型 / 意味契約を維持でき、本体 build と browser の両方で有効性を確認した。前回 f11f951 の失敗理由が path mismatch だったことまでは直接観測していない。
- next.config と loader guard に対象 path が重複し、新しい decorated source の登録漏れが発生し得る。未登録時に通常 build が必ず fail する保証もない（過去 probe では wrapper が実行されないケースもあった）。恒久採用するなら小さな明示的 target list と、TypeScript AST で実 Decorator 使用箇所・登録集合を比較する回帰 check を検討する。規則のために Domain directory / naming を変更しない。今回は guard 以上の汎用機構を導入していない。
- `next/dist/build/swc` は Next の内部 API。lockfile で現行 Next 16.4.6 の挙動を確認したが、更新時には通常の production/dev、actual decorated method の success/failure、map/stack の回帰が必要。現行 package.json の version range は変更しない。
- Nu との source 共通性を実験上重視するなら限定 Loader は成立する。特殊な build 設定を長期運用したくないなら明示 catch が依然最も単純な代替案。将来の library 内部の decorated source は事前変換済み JS と型宣言で配布できる可能性があるが、利用側 Application が Decorator を自身の source に適用する場合はその compiler の互換性が必要。全体 bundler 変更、legacy 化、型契約の緩和を推奨しない。
- Ne の現段階の提案は、今回の成功を証拠として Principal Architect と採否を協議すること。恒久採用、正式 Architecture Specification、Create UI / Reference Handoff、羊の独立 Review、Merge は未承認。実験差分は config と loader の2ファイルを戻すことで既定設定へ復元できる。最終 cleanup commit の CI は別途確認する。


## #31 — 羊による基盤 Review と暫定 Loader の回帰検知

[Principal Architect の暫定採用判断](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#issuecomment-7527155883) と [羊の独立 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#pullrequestreview-6247197714) を受け、限定 SWC Loader を現行 Next に対する暫定 Compiler adaptation として維持する。恒久 Architecture にはしない。羊は固定 HEAD 9825853 で install / Lint / Typecheck / 237 Runtime Tests / Production Build / diff check と実 Next HTTP の独立検証に成功したが、Create UseCase rule の削除で通常 Build と独立 SWC の Create 統合 Test が通ることを再現した。Create UI が Route Graph にまだ接続されていないためであり、P2 として回帰検知を求めている。

- `scripts/build/standard-method-decorator-targets.json` に現在の2 source を一元登録し、Next config の basename + path condition と CJS loader の resourcePath guard が同じ一覧を利用する。Application の source / 型 / Error Translation / CQ 契約は変更しない。Turbopack 既定変換・Next version・package・tsconfig・CI workflow も変更しない。
- 通常の `npm test` に `tests/standard-method-decorator-registration.test.mjs` を追加。src 全体の TypeScript AST で Decorator node を探索し、明示登録集合と実際に import した next.config の実効 rule を比較する。basename 重複、path boundary / suffix、loader 指定、同名対象外を確認する。Create UseCase rule 削除 / 登録削除を負例として検証し、実 CJS loader を固定の最小 Method Decorator fixture で呼び出し、対象ごとの guard、wrapper 実行、receiver / 引数 / result と非空 source map を確認する。
- これは静的な登録漏れ検知と単体変換の回帰検証であり、実 Next の loader pipeline を通した成功・失敗の完全な代替にはならない。Create UI 接続後の実経路と Next 更新時の確認は以下を参照。CodeQL alert の dismiss / suppression は行わない。

### Next / SWC 更新時と暫定適応撤去時の確認手順

1. 更新候補を隔離した checkout で lockfile と指定 Node に従い install し、`npm run lint`、`npm run typecheck`、`npm test`、`npm run build`、`git diff --check` を実施する。現在の確認済み Next は 16.4.6。対象追加時は実 Decorator source と対象一覧の不一致がないことを Test で確認する。
2. `node scripts/diagnostics/standard-method-decorator-probe.mjs` と `--loader-comparison` を使い、通常 Turbopack と明示 SWC の最小 Method Decorator の引数・wrapper・result を比較する。この比較だけでは Application での成立を判断しない。
3. 実 Next dev と build/start を loopback のみに bind し、実 Browser で Client Component の hydration 後に React DI 配下の Create UseCase を実行する。Create UI が未接続の場合のみ、隔離 checkout 内に一時 Client Page を作る。既存 [固定診断 source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/a6561d8a4b42e97ec2567bdd084f7334107ba72b/scripts/diagnostics/application-decorator-probe.mjs) の実行契約を参考にし、過去の CDP callback dispatch をそのまま恒久再導入しない。公開 route や本番データには接続しない。
4. 正常 Create の canonical UUID v7、trim title、日付と順序付き highlights、実 POST 201 と GET を確認する。空 title の InvalidTitle → Concrete UseCaseError / RangeError（送信前）と、有効な UseCase 入力に対して検証専用 fetch adapter で POST body を不正値へ変更した実 HTTP 422 → RepositoryError → UseCaseError（status / trace / safe UiError）、非同期通信 rejection の original cause を確認する。両 decorated method の wrapper が実際に動作した証拠を記録する。可能なら非空 source map の引渡しと元 TS 行番号、HMR も検証し、未検証範囲を明記する。
5. 通常 Compiler が標準 Method Decorator を同じ意味で処理できる場合のみ、隔離環境で config の適応、loader、対象一覧、対応登録 Test を撤去して上記一式を再実行する。正常値と変換済み Error の双方を確認し、単なる Build 成功を撤去根拠にしない。製品 source の型・意味契約は維持する。検証 fixture を削除し、証拠と固定 SHA を記録して採否を協議する。

基盤 Checkpoint は羊の P2 再確認まで未受入。Create UI / 正式 Handoff / Merge はまだ行わない。


## #31 — 基盤 Checkpoint 受入と Create UI 準備

[羊の再 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#pullrequestreview-6247497174) により固定 HEAD `dd0197d2c908f2bb511e344a1f4767a78dc90562` の P2 解消・基盤受入を確認。独立環境で install / lint / typecheck / 240 runtime tests / production build / diff check、および rule 削除・対象一覧削除・未登録 decorator source・guard 除外の4種の実ファイル mutation 検知が成功。通常 CI [48136203177](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48136203177) も成功。Create UI の最終受入ではない。

### UI 前段の直接移植

固定 Nu `b6130c8b92022d761fcb1e62ae4d5915b266cd0b` の次の2ファイルを alias のみ適応して移植する。§11.3 の直接移植方針を維持し、UI Component・Framework API には依存させない。

- `app/contexts/TravelPlanner/kernel/Place/presentation/view-models/RegionOption.ts` → `src/contexts/TravelPlanner/kernel/Place/presentation/view-models/RegionOption.ts`。NFKC / trim / lowercase / kana 正規化、漢字・読み・コード部分一致、Domain 順を維持。選択済み除外・候補開閉は Picker の責務として後続へ。
- `app/ui/support/navigation/readDestinationRegionQuery.ts` → `src/ui/support/navigation/readDestinationRegionQuery.ts`。unknown の単一値または配列から既知 ID の初出順で重複除去。Next の URLSearchParams / searchParams は caller で配列等に適応する。検索入力の正規化と URL identity の厳密性を混同しない。

Nu `tests/ui/TravelPlanPages.test.ts` の地域検索・URL 初期値に対応する assertion を pure operation test に移し、正規化・部分一致・Domain 順・未知値の負例も補完する。元 UI test の選択済み除外、候補なし表示、Enter 抑止、初期タイトル、Focus / Keyboard / Pointer 等の assertion は未移植の UI integration test として残る。pure test を元 UI test 全体の代替とは扱わない。

### 正式 UI Reference Handoff の状態

Nu [#135](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/pull/135) は Draft、最新 HEAD `09fd30f5ea9d3cee771962be005f40e563b00044`。最新独立 Review は [f914511 の条件付き受入](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/pull/135#pullrequestreview-6238371296) であり、高さ180px以下の Toast Close focus 輪郭の修正は commit されているが [最終再確認依頼](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/pull/135#issuecomment-7513805725) 以降の受入判定を確認できない。Package README も最終受入未完了を明記している。

従来の Handoff gate を維持し、正式移送・Create UI / Feedback / Navigation の実装は Principal Architect の移送 SHA 固定と正式 Handoff 確認後に行う。今回の pure port は承認済み実装 source からの前段準備に限定し、Reference の暫定版、coordination 資料、画像を Ne へ移送しない。PR #31 は継続、Draft 維持、Merge なし。

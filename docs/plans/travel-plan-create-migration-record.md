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

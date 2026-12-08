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
| domain/entities/TravelPlan.ts | visits field、親 ID 一致・重複・Place ID 検証、defensive copy、assertValidVisitPlaces | createWithPlaces（独立した関連取得）、Visit / PlaceId imports |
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
- tests/support/DateTimes.test.ts: 暦日の形式・実在性、UTC parse / difference、timezone formatter の runtime assertion。TS の型拒否テストは別途必要。
- tests/support/UuidAndStringValidation.test.ts: UUID v7 と TravelPlanId、文字列長。Visit / CostEstimate / Place の ID は対象外。

Node Test の alias 解決のみ harness で適応する。独立 Review / CI / 実ブラウザ結果はこの記録とは別に報告する。

### 現段階で変更しないもの

TravelPlanSummary / list Query / HTTP GET / Fake / Fixture / Home / PlanList、ready の表示契約。TemporalStatus の移植は純粋分類機構に限り、ready 廃止や既存画面の製品仕様変更を確定しない。Application Create UseCase、Repository.create、HTTP Schema / Mapper / Error translation の接続、CommandExecution / Watcher、POST / Create UI は後続段階。Reference package の正式移送も未実施。

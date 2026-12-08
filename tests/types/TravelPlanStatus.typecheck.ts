import { TravelPlanTemporalStatus } from '../../src/contexts/TravelPlanner/kernel/TravelPlan/domain/statuses/TravelPlanTemporalStatus'

const temporal: TravelPlanTemporalStatus = TravelPlanTemporalStatus.from({ startDate: '2026-11-02', endDate: undefined }, '2026-11-01')

// @ts-expect-error Concept-owned Operation は分類値ではない。
const operation: TravelPlanTemporalStatus = TravelPlanTemporalStatus.from
// @ts-expect-error 保管状態は予定期間の分類値ではない。
const wrongTemporalAxis: TravelPlanTemporalStatus = 'archived'

if (temporal === TravelPlanTemporalStatus.Ongoing) {
  const narrowed: 'ongoing' = temporal
  void narrowed
}

void [operation, wrongTemporalAxis]

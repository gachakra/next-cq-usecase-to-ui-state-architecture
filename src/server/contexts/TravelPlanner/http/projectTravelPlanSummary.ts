import { StoredRegionId } from '../persistence/StoredRegionId'
import type { StoredTravelPlan } from '../persistence/StoredTravelPlan'

const regionNames = {
  [StoredRegionId.Hokkaido]: '北海道',
  [StoredRegionId.Tohoku]:   '東北',
  [StoredRegionId.Kanto]:    '関東',
  [StoredRegionId.Chubu]:    '中部',
  [StoredRegionId.Kansai]:   '関西',
  [StoredRegionId.Chugoku]:  '中国',
  [StoredRegionId.Shikoku]:  '四国',
  [StoredRegionId.Kyushu]:   '九州',
  [StoredRegionId.Okinawa]:  '沖縄',
} satisfies Record<StoredRegionId, string>

/** Create の保存値から既存 GET の表示用 transport projection を構成する。 */
export function projectTravelPlanSummary(plan: StoredTravelPlan) {
  return {
    id:    plan.id,
    title: plan.title,
    // 準備完了を示す操作は未導入。新規作成は既存表示上の下書き。
    ready:     false,
    startDate: plan.start_date,
    endDate:   plan.end_date,
    regions:   plan.destination_region_ids.map(id => regionNames[id]),
    // Visit は未実装。既存 Fixture の visitNames には影響しない。
    visitNames: [],
  }
}

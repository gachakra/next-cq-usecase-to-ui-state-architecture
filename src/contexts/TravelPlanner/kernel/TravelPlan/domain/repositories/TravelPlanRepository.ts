import type { TravelPlanSummary } from '../TravelPlanSummary'
import type { TravelPlanContent } from '../TravelPlanContent'
import type { TravelPlanId } from '../ids/TravelPlanId'
import type { TravelPlan } from '../entities/TravelPlan'

/**
 * Read / Write の Domain port。一覧は既存の用途別 Summary、作成は canonical
 * TravelPlan を返す。Query の中断を Command の契約に持ち込まない。
 */
export interface TravelPlanRepository {
  list(signal?: AbortSignal): Promise<readonly TravelPlanSummary[]>

  find(id: TravelPlanId, signal?: AbortSignal): Promise<TravelPlan>

  create(content: TravelPlanContent): Promise<TravelPlan>
}

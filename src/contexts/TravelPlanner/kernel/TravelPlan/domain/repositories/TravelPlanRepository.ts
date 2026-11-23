import type { TravelPlanSummary } from '../TravelPlanSummary'

/**
 * 旅行プラン一覧の取得に必要な Read 契約。取得結果は一覧用の要約とする。
 */
export interface TravelPlanRepository {
  list(signal?: AbortSignal): Promise<readonly TravelPlanSummary[]>
}

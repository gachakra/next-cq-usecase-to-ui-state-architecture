import type { TravelPlanSummary } from './TravelPlanSummary'

export type TravelPlanListReader = (signal: AbortSignal) => Promise<readonly TravelPlanSummary[]>

/**
 * 旅行プラン一覧を取得する。取得元へ中断を伝え、取得後に中断済みの一覧を返さない。
 */
export async function travelPlanListRead(
    readPlans: TravelPlanListReader,
    signal: AbortSignal,
): Promise<readonly TravelPlanSummary[]> {
  signal.throwIfAborted()
  const plans = await readPlans(signal)
  signal.throwIfAborted()
  return plans
}

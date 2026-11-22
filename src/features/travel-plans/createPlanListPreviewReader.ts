import type { PlanListPreviewScenario } from './planListPreviewScenario'
import type { TravelPlanListReader } from './travelPlanListRead'
import type { TravelPlanSummary } from './TravelPlanSummary'

/**
 * 開発用シナリオの試行回数を、この取得元のインスタンス内で保持する。
 */
export function createPlanListPreviewReader(
    scenario: PlanListPreviewScenario,
    fetchPreview: typeof fetch = fetch,
): TravelPlanListReader {
  let completedAttempts = 0

  return async (signal) => {
    signal.throwIfAborted()
    const attempt = completedAttempts + 1
    const params = new URLSearchParams({ scenario, attempt: String(attempt) })
    const previewResponse = await fetchPreview(`/api/dev/travel-plans?${params}`, { cache: 'no-store', signal })
    signal.throwIfAborted()

    // HTTP エラーは試行に数える。中断や通信失敗ではシナリオの順番を進めない。
    if (!previewResponse.ok) {
      completedAttempts = attempt
      throw new Error(`Plan list preview returned HTTP ${previewResponse.status}`)
    }

    const previewPlans: TravelPlanSummary[] = await previewResponse.json()
    signal.throwIfAborted()
    completedAttempts = attempt

    return previewPlans
  }
}

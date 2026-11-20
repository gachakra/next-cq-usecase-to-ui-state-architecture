'use client'

import { useCallback, useRef } from 'react'
import type { PlanListPreviewScenario } from './planListPreviewScenario'
import type { TravelPlanSummary } from './TravelPlanSummary'

export function usePlanPreviewLoader(scenario: PlanListPreviewScenario) {

  const completedRequests = useRef(0)

  return useCallback(async (signal: AbortSignal) => {

    const attempt = completedRequests.current + 1
    const params = new URLSearchParams({ scenario, attempt: String(attempt) })

    const previewResponse = await fetch(
        `/api/dev/travel-plans?${params}`, {
          cache: 'no-store',
          signal
        }
    )
    signal.throwIfAborted()

    // HTTP エラーも試行に数える。中断したリクエストはシナリオの順番を進めない。
    if (!previewResponse.ok) {
      completedRequests.current = attempt
      throw new Error(`Plan list preview returned HTTP ${previewResponse.status}`)
    }

    const previewPlans: TravelPlanSummary[] = await previewResponse.json()
    signal.throwIfAborted()
    completedRequests.current = attempt

    return previewPlans
  }, [scenario])
}

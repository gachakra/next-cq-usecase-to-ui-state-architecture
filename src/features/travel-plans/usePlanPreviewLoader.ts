'use client'

import { useMemo } from 'react'
import { createPlanListPreviewReader } from './createPlanListPreviewReader'
import type { PlanListPreviewScenario } from './planListPreviewScenario'
import { travelPlanListRead, type TravelPlanListReader } from './travelPlanListRead'

export function usePlanPreviewLoader(scenario: PlanListPreviewScenario): TravelPlanListReader {
  return useMemo(() => {
    const readPreviewPlans = createPlanListPreviewReader(scenario)
    return (signal) => travelPlanListRead(readPreviewPlans, signal)
  }, [scenario])
}

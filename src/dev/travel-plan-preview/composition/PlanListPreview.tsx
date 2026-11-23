'use client'

import { PlanList } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/PlanList'
import type { PlanListPreviewScenario } from '../planListPreviewScenario'
import { useTravelPlanListPreviewUseCase } from './useTravelPlanListPreviewUseCase'

export function PlanListPreview({
  scenario,
  currentHref,
}: {
  scenario: PlanListPreviewScenario
  currentHref: string
}) {

  const useCase = useTravelPlanListPreviewUseCase(scenario)

  return <PlanList
      useCase={useCase}
      currentHref={currentHref}
  />
}

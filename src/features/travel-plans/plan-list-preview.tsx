'use client'

import { PlanList } from './plan-list'
import type { PlanListPreviewScenario } from './planListPreviewScenario'
import { useTravelPlanListUseCase } from './useTravelPlanListUseCase'

export function PlanListPreview({
  scenario,
  currentHref,
}: {
  scenario: PlanListPreviewScenario
  currentHref: string
}) {

  const useCase = useTravelPlanListUseCase(scenario)

  return <PlanList
      useCase={useCase}
      currentHref={currentHref}
  />
}

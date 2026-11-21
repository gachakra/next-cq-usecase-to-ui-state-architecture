'use client'

import { PlanList } from './plan-list'
import type { PlanListPreviewScenario } from './planListPreviewScenario'
import { usePlanPreviewLoader } from './usePlanPreviewLoader'

export function PlanListPreview({
  scenario,
  currentHref,
}: {
  scenario: PlanListPreviewScenario
  currentHref: string
}) {

  const loadPlans = usePlanPreviewLoader(scenario)

  return <PlanList
      loadPlans={loadPlans}
      currentHref={currentHref}
  />
}

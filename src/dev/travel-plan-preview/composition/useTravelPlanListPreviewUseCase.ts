'use client'

import { useState } from 'react'
import { TravelPlanListUseCase, type TravelPlanListQuery } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/TravelPlanListUseCase'
import { createPlanListPreviewRepository } from '../infrastructure/createPlanListPreviewRepository'
import type { PlanListPreviewScenario } from '../planListPreviewScenario'

/**
 * 同じシナリオの間は、試行回数を保持する取得元と UseCase を再利用する。
 */
export function useTravelPlanListPreviewUseCase(scenario: PlanListPreviewScenario): TravelPlanListQuery {

  const [composition, setComposition] = useState(
      () => composeTravelPlanListPreviewUseCase(scenario))

  if (composition.scenario !== scenario) {
    const nextComposition = composeTravelPlanListPreviewUseCase(scenario)
    setComposition(nextComposition)

    return nextComposition.useCase
  }

  return composition.useCase
}

function composeTravelPlanListPreviewUseCase(scenario: PlanListPreviewScenario) {
  return {
    scenario,
    useCase: new TravelPlanListUseCase(createPlanListPreviewRepository(scenario)),
  }
}

'use client'

import { HomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourney'
import { useQueryExecution } from '@/query/useQueryExecution'
import type { PlanListPreviewScenario } from '../planListPreviewScenario'
import { useTravelPlanListPreviewUseCase } from './useTravelPlanListPreviewUseCase'

export function HomeJourneyPreview({ scenario }: { scenario: PlanListPreviewScenario }) {
  const useCase = useTravelPlanListPreviewUseCase(scenario)
  const execution = useQueryExecution(useCase)
  return <HomeJourney execution={execution}/>
}

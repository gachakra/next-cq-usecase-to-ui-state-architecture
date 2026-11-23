'use client'

import { PlanList } from '../PlanList'
import { useTravelPlanHttpUseCase } from './useTravelPlanHttpUseCase'

export function PlanListFromHttp() {
  const useCase = useTravelPlanHttpUseCase()
  return <PlanList useCase={useCase} currentHref="/travel-plans"/>
}

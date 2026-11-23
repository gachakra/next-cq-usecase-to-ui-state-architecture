'use client'

import { useQueryExecution } from '@/query/useQueryExecution'
import { HomeJourney } from '../components/HomeJourney/HomeJourney'
import { useTravelPlanHttpUseCase } from './useTravelPlanHttpUseCase'

export function HomeJourneyFromHttp() {
  const useCase = useTravelPlanHttpUseCase()
  const execution = useQueryExecution(useCase)
  return <HomeJourney execution={execution}/>
}

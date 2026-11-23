'use client'

import { useQueryExecution } from '@/query/useQueryExecution'
import type { TravelPlanTestCase } from '../../../infrastructure/repositories/testing/TravelPlanTestCase'
import { HomeJourney } from '../../components/HomeJourney/HomeJourney'
import { useTravelPlanFakeUseCase } from './useTravelPlanFakeUseCase'

export function HomeJourneyFromFake({ testCase }: { testCase: TravelPlanTestCase }) {
  const useCase = useTravelPlanFakeUseCase(testCase)
  const execution = useQueryExecution(useCase)
  return <HomeJourney execution={execution}/>
}

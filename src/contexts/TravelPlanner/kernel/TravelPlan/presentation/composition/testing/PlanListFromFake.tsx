'use client'

import type { TravelPlanTestCase } from '../../../infrastructure/repositories/testing/TravelPlanTestCase'
import { PlanList } from '../../components/PlanList/PlanList'
import { useTravelPlanFakeUseCase } from './useTravelPlanFakeUseCase'

export function PlanListFromFake({ testCase }: { testCase: TravelPlanTestCase }) {
  const useCase = useTravelPlanFakeUseCase(testCase)
  return <PlanList useCase={useCase} currentHref={`/travel-plans?test=${testCase}`}/>
}

'use client'

import { useState } from 'react'
import { TravelPlanFakeDataSource } from '../../../infrastructure/repositories/testing/TravelPlanFakeDataSource'
import type { TravelPlanTestCase } from '../../../infrastructure/repositories/testing/TravelPlanTestCase'
import { TravelPlanListUseCase, type TravelPlanListQuery } from '../../../usecases/TravelPlanListUseCase'

export function useTravelPlanFakeUseCase(testCase: TravelPlanTestCase): TravelPlanListQuery {
  const [useCase] = useState(() => new TravelPlanListUseCase(new TravelPlanFakeDataSource(testCase)))
  return useCase
}

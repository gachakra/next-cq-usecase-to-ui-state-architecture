'use client'

import { useState } from 'react'
import { TravelPlanFakeRepository } from '../../../infrastructure/repositories/testing/TravelPlanFakeRepository'
import type { TravelPlanTestCase } from '../../../infrastructure/repositories/testing/TravelPlanTestCase'
import { TravelPlanListUseCase, type TravelPlanListQuery } from '../../../usecases/TravelPlanListUseCase'

export function useTravelPlanFakeUseCase(testCase: TravelPlanTestCase): TravelPlanListQuery {
  const [useCase] = useState(() => new TravelPlanListUseCase(new TravelPlanFakeRepository(testCase)))
  return useCase
}

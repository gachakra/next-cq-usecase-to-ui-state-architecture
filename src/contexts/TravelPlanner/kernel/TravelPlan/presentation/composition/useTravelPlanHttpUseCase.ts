'use client'

import { useState } from 'react'
import { TravelPlanHttpApi } from '../../infrastructure/repositories/TravelPlanHttpApi'
import { TravelPlanListUseCase, type TravelPlanListQuery } from '../../usecases/TravelPlanListUseCase'

export function useTravelPlanHttpUseCase(): TravelPlanListQuery {
  const [useCase] = useState(() => new TravelPlanListUseCase(new TravelPlanHttpApi()))
  return useCase
}

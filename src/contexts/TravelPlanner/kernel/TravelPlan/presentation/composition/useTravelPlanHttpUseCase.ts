'use client'

import { useState } from 'react'
import { TravelPlanHttpRepository } from '../../infrastructure/repositories/TravelPlanHttpRepository'
import { TravelPlanListUseCase, type TravelPlanListQuery } from '../../usecases/TravelPlanListUseCase'

export function useTravelPlanHttpUseCase(): TravelPlanListQuery {
  const [useCase] = useState(() => new TravelPlanListUseCase(new TravelPlanHttpRepository()))
  return useCase
}

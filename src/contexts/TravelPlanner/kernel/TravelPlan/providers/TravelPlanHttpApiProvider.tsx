'use client'

import { type ReactNode, useState } from 'react'
import { TravelPlanHttpApi } from '../infrastructure/repositories/TravelPlanHttpApi'
import { TravelPlanRepositoryProvider } from './TravelPlanRepositoryProvider'

export function TravelPlanHttpApiProvider({ children }: { children: ReactNode }) {

  const [travelPlanHttpApi] = useState(() => new TravelPlanHttpApi())

  return (
      <TravelPlanRepositoryProvider repository={travelPlanHttpApi}>
        {children}
      </TravelPlanRepositoryProvider>
  )
}

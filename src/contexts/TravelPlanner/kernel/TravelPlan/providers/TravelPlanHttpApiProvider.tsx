'use client'

import { type ReactNode, useState } from 'react'
import { HttpApiClient } from '@/support/Http/HttpApiClient'
import { createFetchTransport } from '@/support/Http/createFetchTransport'
import { TravelPlanHttpApi } from '../infrastructure/repositories/TravelPlanHttpApi'
import { TravelPlanRepositoryProvider } from './TravelPlanRepositoryProvider'

export function TravelPlanHttpApiProvider({ children }: { children: ReactNode }) {

  const [travelPlanHttpApi] = useState(() => new TravelPlanHttpApi(new HttpApiClient(createFetchTransport())))

  return (
      <TravelPlanRepositoryProvider repository={travelPlanHttpApi}>
        {children}
      </TravelPlanRepositoryProvider>
  )
}

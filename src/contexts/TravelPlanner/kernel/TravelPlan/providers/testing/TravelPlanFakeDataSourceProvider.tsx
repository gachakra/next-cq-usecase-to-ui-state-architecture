'use client'

import { type ReactNode, useState } from 'react'
import { TravelPlanFakeDataSource } from '../../infrastructure/repositories/testing/TravelPlanFakeDataSource'
import type { TravelPlanTestCase } from '../../infrastructure/repositories/testing/TravelPlanTestCase'
import { TravelPlanRepositoryProvider } from '../TravelPlanRepositoryProvider'

export function TravelPlanFakeDataSourceProvider({ testCase, children }: {
  testCase: TravelPlanTestCase
  children: ReactNode
}) {
  const [travelPlanFakeDataSource] = useState(() => new TravelPlanFakeDataSource(testCase))
  return (
      <TravelPlanRepositoryProvider repository={travelPlanFakeDataSource}>
        {children}
      </TravelPlanRepositoryProvider>
  )
}

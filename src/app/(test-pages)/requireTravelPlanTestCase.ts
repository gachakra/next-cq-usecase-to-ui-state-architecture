import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { isTravelPlanTestCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/testing/TravelPlanTestCase'
import { type travelPlanTestPaths, travelPlanTestRouteHeader } from './travelPlanTestRoutes'

export async function requireTravelPlanTestCase(
    pathname: keyof typeof travelPlanTestPaths,
    value: string | string[] | undefined,
) {

  const requestHeaders = await headers()
  if (requestHeaders.get(travelPlanTestRouteHeader) !== pathname
      || !isTravelPlanTestCase(value)
      || (pathname === '/' && value === 'refresh-error')) {

    notFound()
  }

  return value
}

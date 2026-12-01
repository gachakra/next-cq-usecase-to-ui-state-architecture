export const travelPlanTestRouteHeader = 'x-michi-travel-plan-test-route'

export const travelPlanTestPaths = {
  '/':             '/__test/home',
  '/travel-plans': '/__test/travel-plans',
} as const

/**
 * Rewrite 先とブラウザ上の公開 URL を同じ Navigation の現在地として扱う。
 * Test Harness が所有する変換であり、通常 UI はこの契約を知らない。
 */
export function toPublicTravelPlanPathname(pathname: string): string {
  if (pathname === travelPlanTestPaths['/']) {
    return '/'
  }
  if (pathname === travelPlanTestPaths['/travel-plans']) {
    return '/travel-plans'
  }

  return pathname
}

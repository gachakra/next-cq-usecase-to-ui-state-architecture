/**
 * 公開 UI の pathname と URL の生成を所有する。
 * App Router の filesystem route、Test Rewrite、Query identity、HTTP API URL は所有しない。
 * 通常 API の ID は canonical 形式。開発用 List fixture の reference ID を含む文字列も
 * path segment として encode する。Route の受理・対象の存在確認は所有しない。
 */
export const RoutePath = {
  Home:             '/',
  TravelPlanList:   '/travel-plans',
  TravelPlanCreate: '/travel-plans/new',
  PlaceList:        '/places',

  travelPlanDetail(id: string): string {
    return `${RoutePath.TravelPlanList}/${encodeURIComponent(id)}`
  },
} as const

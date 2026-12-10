/**
 * 公開 UI の pathname と URL の生成を所有する。
 * App Router の filesystem route、Test Rewrite、Query identity、HTTP API URL は所有しない。
 * 一覧には sample ID もあるため、詳細へのリンク生成は canonical ID に限定せず、
 * path segment として encode する。未実装の詳細 route の存在を保証しない。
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

/** 一覧専用 projection。既存 sample identity を含み、canonical TravelPlan ID とは区別する。 */
export type TravelPlanSummary = {
  id: string
  title: string
  ready: boolean
  startDate: string
  endDate: string | undefined
  regions: readonly string[]
  visitNames: readonly string[]
}

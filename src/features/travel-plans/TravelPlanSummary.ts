export type TravelPlanSummary = {
  id: string
  title: string
  ready: boolean
  startDate: string
  endDate: string
  regions: readonly string[]
  visitNames: readonly string[]
}

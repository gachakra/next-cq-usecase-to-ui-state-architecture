import { TravelPlanTemporalStatus } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/statuses/TravelPlanTemporalStatus'
import type { TravelPlanSummary } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanSummary'

const japanDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone:        'Asia/Tokyo',
  calendar:        'iso8601',
  numberingSystem: 'latn',
  year:            'numeric',
  month:           '2-digit',
  day:             '2-digit',
})

export function japanCalendarDate(instant: Date): string {
  const { year, month, day } = Object.fromEntries(
      japanDateFormatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  )
  return `${year}-${month}-${day}`
}

/**
 * 予定期間内のプランは確定した帰着日順、未定はその後。同日・未定同士・出発前は取得順を保つ。
 */
export function selectHomeJourneyPlans(
    plans: readonly TravelPlanSummary[],
    today: string,
): TravelPlanSummary[] {

  const ongoing: TravelPlanSummary[] = []
  const upcoming: TravelPlanSummary[] = []

  for (const plan of plans) {
    const temporalStatus = TravelPlanTemporalStatus.from(plan, today)
    if (temporalStatus === TravelPlanTemporalStatus.Ongoing) {
      ongoing.push(plan)
    }
    else if (temporalStatus === TravelPlanTemporalStatus.Upcoming) {
      upcoming.push(plan)
    }
  }

  ongoing
      .sort((first, second) => {
        if (first.endDate === undefined) {
          return second.endDate === undefined ? 0 : 1
        }
        if (second.endDate === undefined) {
          return -1
        }
        return first.endDate.localeCompare(second.endDate)
      })

  return [...ongoing, ...upcoming]
      .slice(0, 3)
}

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
 * 旅行中のプランは終了日順に並べ、同日と出発前のプランは取得順を保つ。
 */
export function selectHomeJourneyPlans(
    plans: readonly TravelPlanSummary[],
    today: string,
): TravelPlanSummary[] {

  const ongoing: TravelPlanSummary[] = []
  const upcoming: TravelPlanSummary[] = []

  for (const plan of plans) {
    if (plan.endDate < today) {
      continue
    }

    if (plan.startDate <= today) {
      ongoing.push(plan)
    }
    else {
      upcoming.push(plan)
    }
  }

  ongoing
      .sort((first, second) =>
          first.endDate.localeCompare(second.endDate))

  return [...ongoing, ...upcoming]
      .slice(0, 3)
}

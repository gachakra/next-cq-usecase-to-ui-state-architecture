import type { TravelPlan } from '../../domain/entities/TravelPlan'
import { TravelPlanTemporalStatus } from '../../domain/statuses/TravelPlanTemporalStatus'
import { formatDestinationRegions } from '../converters/formatDestinationRegions'

const temporalLabels = {
  [TravelPlanTemporalStatus.Upcoming]: '今後',
  [TravelPlanTemporalStatus.Ongoing]:  '期間中',
  [TravelPlanTemporalStatus.Past]:     '過去',
} satisfies Record<TravelPlanTemporalStatus, string>

/**
 * 読み取り Detail の表示目的に限定した projection。未取得は caller が undefined として扱い、
 * 取得済みの任意項目の未設定とは区別する。時計・通信・React State は所有しない。
 */
export interface PlanDetailOverview {
  readonly title: string
  readonly destination: string
  readonly startDate: string
  readonly endDate: string
  readonly temporalLabel: string
  readonly description: string | undefined
  readonly highlights: readonly string[]
}

export const PlanDetailOverview = {

  from(plan: TravelPlan, today: string | undefined): PlanDetailOverview {
    return {
      title:         plan.title,
      destination:   formatDestinationRegions(plan.destinationRegionIds),
      startDate:     plan.startDate,
      endDate:       plan.endDate ?? '未定',
      temporalLabel: today === undefined ? '' : temporalLabels[TravelPlanTemporalStatus.from(plan, today)],
      description:   plan.description === '' ? undefined : plan.description,
      highlights:    plan.highlights,
    }
  },
} as const

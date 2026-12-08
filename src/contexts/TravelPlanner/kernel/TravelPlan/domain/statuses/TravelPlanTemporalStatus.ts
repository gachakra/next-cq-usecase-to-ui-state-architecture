import type { TravelPlanContent } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanContent'

/**
 * 基準となる暦日と予定期間との関係。旅行の実績や準備状況を表す値ではなく、
 * 暦日が変わるだけでも変化するため永続化しない。
 */
const temporalStatusValues = {
  /**
   * 予定出発日が基準日より後にある。出発日当日からは予定期間内として扱う。
   * 帰着日が未定でも、予定出発日より前ならこの区分になる。
   */
  Upcoming: 'upcoming',

  /**
   * 予定出発日以降で、帰着日当日までの暦日、または帰着日が未定の計画。
   * 実際に出発したか、現在旅行中かはこの分類から判断できない。
   */
  Ongoing: 'ongoing',

  /**
   * 確定している予定帰着日が基準日より前にある。帰着日当日は含まない。
   * 未定の帰着日や、実際の旅行の終了・中止をこの値として扱わない。
   */
  Past: 'past',
} as const

/**
 * 予定期間の分類値。分類を求める操作とは独立した Literal Union Type。
 */
export type TravelPlanTemporalStatus = typeof temporalStatusValues[keyof typeof temporalStatusValues]

/**
 * TravelPlan の予定期間を分類する値と操作。日付以外の状態軸とは独立する。
 */
export const TravelPlanTemporalStatus = {
  ...temporalStatusValues,

  /**
   * 検証済みの YYYY-MM-DD の予定日と、呼び出し元が選んだ同形式の基準日を比較する。
   * 出発日・帰着日は両端を含む。時計の参照やタイムゾーンの選択は呼び出し元が所有する。
   */
  from(plan: Pick<TravelPlanContent, 'startDate' | 'endDate'>, today: string): TravelPlanTemporalStatus {

    if (plan.startDate > today) {
      return temporalStatusValues.Upcoming
    }
    if (plan.endDate !== undefined && plan.endDate < today) {
      return temporalStatusValues.Past
    }
    return temporalStatusValues.Ongoing
  },
} as const

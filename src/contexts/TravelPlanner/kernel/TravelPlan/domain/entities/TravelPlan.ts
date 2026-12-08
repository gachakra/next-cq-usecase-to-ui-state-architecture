import type { TravelPlanContent } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanContent'
import type { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'
import { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import { TravelPlanInvariantError, TravelPlanInvariantErrorCode } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError'

/**
 * TravelPlanner Context で共有する、成立済み旅行プランの canonical representation。
 * 6基本項目の Content と必須の identity を持つ。帰着日が未定でも成立する。
 */
export type TravelPlan = TravelPlanContent & {
  readonly id:     TravelPlanId
  // Deferred: Visit 導入時に親 ID・Visit の invariant と一緒に復元を検討する。
  // readonly visits: readonly TravelPlanVisit[]
}

/**
 * TravelPlan の値構築を所有する。UUID 発行や Repository I/O は行わない。
 */
export const TravelPlan = {

  /**
   * Boundary で検証済みの値から新しい Domain object を構築する。
   * 行き先 Region を検証する。Visit 固有の検証は今回の対象外。
   * 行き先 / highlights を defensive copy し、description の presence は保持する。
   * Server Create や全 Content の runtime validation を意味しない。
   */
  create(plan: TravelPlan): TravelPlan {

    TravelPlan.assertValidDestinationRegions(plan.destinationRegionIds)

    // Deferred: Visit 導入時は親 ID 一致、Spot ID、Place / Visit ID の一意性を
    // 検証し、配列と各 Visit を defensive copy する。Visit 型・Error code・PlaceId
    // と併せ、Nu b6130c8 の TravelPlan.ts（移植記録 §第1段階）から復元を再評価する。

    return {
      ...plan,
      destinationRegionIds: [...plan.destinationRegionIds],
      highlights:           [...plan.highlights],
      // visits:               plan.visits.map(visit => ({ ...visit })),
    }
  },

  /**
   * 行き先の順序を保ちつつ、既知の Region を一つ以上求める。Spot の所在地はこの検証の条件にしない。
   */
  assertValidDestinationRegions(regionIds: readonly RegionId[]): void {

    if (
          !Array.isArray(regionIds)
          || regionIds.length < 1
          || regionIds.length > RegionId.all.length
          || !Array.from(regionIds).every(RegionId.isValid)
          || new Set(regionIds).size !== regionIds.length
    ) {
      throw new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidDestinationRegions)
    }
  },
} as const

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

    // Deferred: Visit の親 ID 一致、Place ID・重複禁止、Visit ID の検証。
    // if (plan.visits
    //     .some(visit => visit.travelPlanId !== plan.id)) {
    //
    //   throw new TravelPlanInvariantError(
    //       TravelPlanInvariantErrorCode.VisitParentMismatch)
    // }
    //
    // TravelPlan.assertValidVisitPlaces(
    //     plan.visits
    //         .map(visit => visit.placeId))
    //
    // if (new Set(plan.visits.map(visit => visit.id)).size !== plan.visits.length) {
    //   throw new TravelPlanInvariantError(TravelPlanInvariantErrorCode.DuplicateVisitId)
    // }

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

  // Deferred: Visit の入力契約導入時に復元候補とする。
  // /**
  //  * Visit は Spot の ID を使い、同一 Plan で同じ Spot を重複させない。
  //  * 保存済みかどうかは Server が確認する。複数回訪問・日時導入時に重複の規則を再評価する。
  //  */
  // assertValidVisitPlaces(placeIds: readonly PlaceId[]): void {
  //
  //   if (!Array.from(placeIds).every(PlaceId.isValid)) {
  //     throw new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidVisitPlace)
  //   }
  //
  //   if (new Set(placeIds).size !== placeIds.length) {
  //
  //     throw new TravelPlanInvariantError(
  //         TravelPlanInvariantErrorCode.DuplicateVisit)
  //   }
  // },
} as const

import { TravelPlanTitle } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle'
import { TravelPlan } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan'
import type { TravelPlanContent } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanContent'
import { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'
import type { TravelPlanResponse } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/schemas/TravelPlanResponseSchema'
import type { TravelPlanCreateRequest } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/schemas/TravelPlanCreateRequestSchema'

/**
 * 検証済み transport DTO と TravelPlan Domain value の相互 mapping を所有する。
 *
 * Zod parse は HTTP adapter が通信 boundary で実行する。Domain 再構成時の
 * Value Object invariant は Domain 側の parse に委ねる。
 */
export const TravelPlanMapper = {

  /**
   * 基本情報から、ID を持たない作成候補を transport へ写す。帰着日未定は常に null を出力し、description の absence は保持する。
   */
  toCreateRequest(content: TravelPlanContent): TravelPlanCreateRequest {
    return {
      plan_title:             content.title,
      destination_region_ids: [...content.destinationRegionIds],
      start_date:             content.startDate,
      end_date:               content.endDate ?? null,
      ...(Object.hasOwn(content, 'description') ? { description: content.description ?? null } : {}),
      highlights:             [...content.highlights],
      // Deferred: Visit 保存契約の導入時に復元候補。
      // place_ids_to_visit:     [...placeIdsToVisit],
    }
  },

  /**
   * 検証済み response から TravelPlan を構成する。
   * 帰着日の null は内部の undefined に写す。description の own property は応答に従う。
   */
  toDomain(response: TravelPlanResponse): TravelPlan {

    const id = TravelPlanId.parse(response.id)
    return TravelPlan.create({
      id,
      title:                TravelPlanTitle.parse(response.title),
      destinationRegionIds: response.destination_region_ids,
      startDate:            response.start_date,
      endDate:              response.end_date ?? undefined,
      ...(Object.hasOwn(response, 'description')
          ? { description: response.description ?? undefined }
          : {}),
      highlights:           response.highlights,
      // visits:               response.visits.map(visit => TravelPlanVisitMapper.toDomain(id, visit)),
    })
  },
} as const

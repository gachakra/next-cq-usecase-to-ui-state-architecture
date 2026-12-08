import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'

/**
 * Create の Application 入力。生の title を持ち、Domain / Form / DTO ではない。
 * 出発日は必須。帰着日を決めていない場合は endDate に undefined を渡す。
 * description は任意。全 Content 保存では省略 / undefined のどちらも置換後に説明がないことを意味する。
 * HTTP の表現は Infrastructure が所有し、Input に null や PUT の required nullable を持ち込まない。
 */
export interface TravelPlanInput {

  readonly title: string

  readonly destinationRegionIds: readonly RegionId[]

  readonly startDate: string

  readonly endDate: string | undefined

  readonly description?: string | undefined

  readonly highlights: readonly string[]

  // Deferred: Visit 導入時に Create の全 Place ID 入力を復元する候補。
  // readonly placeIdsToVisit: readonly PlaceId[]
}

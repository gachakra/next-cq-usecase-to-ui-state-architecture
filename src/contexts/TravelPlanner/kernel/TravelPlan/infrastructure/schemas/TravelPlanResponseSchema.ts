import { z } from 'zod'

import { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'
import { DestinationRegionIdsSchema } from './DestinationRegionIdsSchema'
import { TravelPlanDateSchema } from './TravelPlanDateSchema'

/**
 * 旅行プランの Response contract。description の absence / null / 文字列を受理する。
 * 帰着日未定は end_date の null として必ず応答に含め、Mapper が内部値に変換する。
 */
export const TravelPlanResponseSchema = z.object({
  id:                     z.string().refine(TravelPlanId.isValid, 'Expected a lowercase canonical UUID v7.'),
  title:                  z.string()
      .min(1)
      .max(80),
  destination_region_ids: DestinationRegionIdsSchema,
  start_date:             TravelPlanDateSchema,
  end_date:               TravelPlanDateSchema.nullable(),
  description:            z.string()
      .nullable()
      .optional(),
  highlights:             z.array(z.string().min(1)),
  // Deferred: Visit 保存契約の導入時に visits の response schema を復元する候補。
})
    .strict()

/**
 * Validated transport representation inferred from TravelPlanResponseSchema.
 */
export type TravelPlanResponse = z.infer<typeof TravelPlanResponseSchema>

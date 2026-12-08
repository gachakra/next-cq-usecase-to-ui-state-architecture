import { z } from 'zod'

import { TravelPlanIdSchema } from './TravelPlanIdSchema'
import { DestinationRegionIdsSchema } from './DestinationRegionIdsSchema'
import { TravelPlanDateSchema } from './TravelPlanDateSchema'

/**
 * TravelPlan API の Server egress contract。Client Context の schema は参照しない。
 * description の presence を保持し、帰着日の未定は end_date の null として Store と同じ値を返す。
 */
export const TravelPlanResponseSchema = z.object({
  id:                     TravelPlanIdSchema,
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

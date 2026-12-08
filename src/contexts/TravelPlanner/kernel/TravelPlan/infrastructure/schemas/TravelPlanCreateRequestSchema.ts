import { z } from 'zod'

import { DestinationRegionIdsSchema } from './DestinationRegionIdsSchema'
import { TravelPlanDateSchema } from './TravelPlanDateSchema'

/**
 * 新規作成専用の Client transport contract。開始日と行き先地域を必須にし、帰着日未定は明示的な null で受け取る。
 * description の省略 / null / 具体値、空 highlights はそのまま保ち、帰着日の指定時だけ日付順序を検証する。
 */
export const TravelPlanCreateRequestSchema = z.object({
  plan_title:             z.string()
      .min(1)
      .max(80),
  destination_region_ids: DestinationRegionIdsSchema,
  start_date:             TravelPlanDateSchema,
  end_date:               TravelPlanDateSchema.nullable(),
  description:            z.string()
      .nullable()
      .optional(),
  highlights:             z.array(z.string().min(1)),
  // Deferred: Visit 保存契約の導入時に place_ids_to_visit を復元する候補。
})
    .strict()
    .refine(value => value.end_date === null || value.start_date <= value.end_date, {
      message: 'End date must not precede start date.',
      path:    ['end_date'],
    })

/**
 * Create の JSON DTO。未保存 Form や Domain value を HTTP body として流用しない。
 */
export type TravelPlanCreateRequest = z.infer<typeof TravelPlanCreateRequestSchema>

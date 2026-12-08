import { z } from 'zod'

import { DestinationRegionIdsSchema } from './DestinationRegionIdsSchema'
import { TravelPlanDateSchema } from './TravelPlanDateSchema'

/**
 * 新規作成専用の Server ingress contract。PATCH の省略可能な基本情報は流用しない。
 * description は省略なら absence、null は明示的な値なし。空 highlights は許可する。
 * id 等の余分な field は拒否する。帰着日はキーを必須にし、指定時だけ日付順序を検証する。
 */
export const TravelPlanCreateRequestSchema = z.object({
  plan_title:             z.string()
      .trim()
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
 * 作成の検証済み JSON 入力。ID は Server が発行する。
 */
export type TravelPlanCreateRequest = z.infer<typeof TravelPlanCreateRequestSchema>

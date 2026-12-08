import { z } from 'zod'
import { TravelPlanDateSchema } from './TravelPlanDateSchema'

/**
 * 既存の一覧用 transport projection。canonical 作成応答と異なり、公開 sample ID、
 * 表示地域名、準備状態、訪問名を保持する。余分な field は一覧へ投影しない。
 * endDate は transport で required nullable、内部 Summary では required undefined union。
 */
export const TravelPlanSummaryListResponseSchema = z.array(z.object({
  id:         z.string(),
  title:      z.string(),
  ready:      z.boolean(),
  startDate:  TravelPlanDateSchema,
  endDate:    TravelPlanDateSchema.nullable(),
  regions:    z.array(z.string()),
  visitNames: z.array(z.string()),
}))

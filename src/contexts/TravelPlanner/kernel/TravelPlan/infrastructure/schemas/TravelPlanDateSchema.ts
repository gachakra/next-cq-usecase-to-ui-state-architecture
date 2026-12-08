import { z } from 'zod'

/**
 * Client transport で扱う TravelPlan の予定日。YYYY-MM-DD の Gregorian 暦日を
 * Form や Application と同じ 0001〜9999 年に制限する。未定の扱いは使用する項目が決める。
 */
export const TravelPlanDateSchema = z.iso.date()
    .refine(value => !value.startsWith('0000-'), 'Expected a year between 0001 and 9999.')

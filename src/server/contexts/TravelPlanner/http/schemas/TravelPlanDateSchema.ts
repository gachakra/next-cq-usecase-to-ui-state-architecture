import { z } from 'zod'

/**
 * Server ingress / egress の予定日。YYYY-MM-DD の Gregorian 暦日を
 * Native date input で再編集できる 0001〜9999 年に制限する。未定は各 DTO が表す。
 */
export const TravelPlanDateSchema = z.iso.date()
    .refine(value => !value.startsWith('0000-'), 'Expected a year between 0001 and 9999.')

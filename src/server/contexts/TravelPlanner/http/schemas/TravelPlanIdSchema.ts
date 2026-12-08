import { z } from 'zod'

/**
 * Server ingress / egress で用いる ID contract。Client Domain から独立して検証する。
 * version / variant に加え、小文字のみ・正規化なしというアプリの受理方針を適用する。
 */
export const TravelPlanIdSchema = z.uuidv7()
    .length(36)
    .refine(
        value => value === value.toLowerCase(),
        'TravelPlan ID must be lowercase.',
    )

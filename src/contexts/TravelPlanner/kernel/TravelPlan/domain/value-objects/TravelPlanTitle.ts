declare const travelPlanTitleBrand: unique symbol

/**
 * TravelPlan の title invariant を満たす Value Object。
 */
export type TravelPlanTitle = string & {
  readonly [travelPlanTitleBrand]: 'TravelPlanTitle'
}

/**
 * TravelPlanTitle の生成 operation。
 */
export const TravelPlanTitle = {

  /**
   * untrusted text を正規化し、1〜80文字の TravelPlanTitle を生成する。
   *
   * @throws RangeError 正規化後の文字数が invariant を満たさない場合。
   */
  parse(value: string): TravelPlanTitle {

    const normalized = value.trim()

    if (normalized.length === 0 || normalized.length > 80) {
      throw new RangeError(
          `Travel plan title must contain between 1 and 80 characters (received length: ${normalized.length}).`,
      )
    }

    return normalized as TravelPlanTitle
  },
} as const

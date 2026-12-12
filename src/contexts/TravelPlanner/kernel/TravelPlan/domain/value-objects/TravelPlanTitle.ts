import { TravelPlanInvariantError, TravelPlanInvariantErrorCode } from '../errors/TravelPlanInvariantError'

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
   * @throws TravelPlanInvariantError 正規化後の文字数が invariant を満たさない場合（InvalidTitleLength）。
   */
  parse(value: string): TravelPlanTitle {

    const normalized = value.trim()

    if (normalized.length === 0 || normalized.length > 80) {
      throw new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidTitleLength)
    }

    return normalized as TravelPlanTitle
  },
} as const

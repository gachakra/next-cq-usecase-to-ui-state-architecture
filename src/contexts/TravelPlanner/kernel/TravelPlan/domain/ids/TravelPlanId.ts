import { Uuids } from '@/support/Uuid/Uuids'

declare const travelPlanIdBrand: unique symbol

/**
 * Server が作成時に発行する、小文字 canonical UUID v7 の旅行プラン識別子。
 * Brand は他の文字列との取り違えを防ぐ。外部入力は必ず parse / isValid を通す。
 */
export type TravelPlanId = string & {
  readonly [travelPlanIdBrand]: 'TravelPlanId'
}

/**
 * TravelPlan ID の受理形式を所有する。生成・URL encoding・存在確認は担当しない。
 */
export const TravelPlanId = {

  /**
   * version=7 / RFC variant を満たす、小文字 canonical text かを判定する。
   * UUID 標準自体は大文字も許すが、このアプリでは一意な表記のため小文字だけを受理する。
   */
  isValid(value: unknown): value is TravelPlanId {
    return Uuids.isCanonicalV7(value)
  },

  /**
   * 外部の文字列を検証する。trim / case 変換で別の識別子へ暗黙に補正しない。
   *
   * @throws RangeError 小文字 canonical UUID v7 でない場合。
   */
  parse(value: string): TravelPlanId {

    if (!TravelPlanId.isValid(value)) {
      throw new RangeError(
          'Travel plan ID must be a lowercase canonical UUID v7.',
      )
    }

    return value
  },
} as const

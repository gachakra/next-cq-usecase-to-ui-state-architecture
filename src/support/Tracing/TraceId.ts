import { Strings } from '@/support/String/Strings'

declare const traceIdBrand: unique symbol

/**
 * request / operation / distributed trace を相関付ける opaque identifier。
 */
export type TraceId = string & {
  readonly [traceIdBrand]: 'TraceId'
}

/**
 * TraceId の生成・validation operation。
 * 純粋な文字列処理だけに依存し、Nitro / SSR / browser で利用できる。
 * request state や Vue / Nuxt の injection context を保持しない。
 */
export const TraceId = {

  /**
   * 外部から受け取った文字列を正規化して TraceId にする。
   *
   * @throws RangeError 空文字列の場合。
   */
  parse(value: string): TraceId {

    const traceId = TraceId.tryParse(value)

    if (traceId === undefined) {
      throw new RangeError('TraceId must not be empty.')
    }

    return traceId
  },

  /**
   * unknown value が有効な TraceId なら正規化して返す。
   *
   * @param value 検査・正規化する値。
   * @returns trim 済みの TraceId。string でないか空文字列なら undefined。
   */
  tryParse(value: unknown): TraceId | undefined {
    const normalized = Strings.trimNonEmptyOrUndefined(value)

    return normalized === undefined
        ? undefined
        : normalized as TraceId
  },
} as const

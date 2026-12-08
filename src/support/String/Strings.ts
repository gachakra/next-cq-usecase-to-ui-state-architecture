/**
 * string の検査・正規化を行う domain-agnostic utility。
 * DOM / Vue / Node 固有 API を要求せず、Nitro / SSR / browser で利用できる。
 */
export const Strings = {

  /**
   * 空文字列だけを undefined に変換し、それ以外は元の文字列を返す。
   *
   * trim は行わず、whitespace だけの文字列や前後の空白も保持する。
   * 空文字列を値なしとして扱うかどうかは、呼び出し側の field policy が決める。
   */
  toUndefinedIfEmpty(value: string): string | undefined {
    return value === '' ? undefined : value
  },

  /**
   * unknown value が非空の string なら trim して返す。
   *
   * @param value 検査・正規化する値。
   * @returns trim 済みの非空文字列。string でないか空文字列なら undefined。
   */
  trimNonEmptyOrUndefined(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined
    }

    const trimmed = value.trim()
    return trimmed === '' ? undefined : trimmed
  },
  /**
   * trim 後の文字数が指定した inclusive range に収まる string か判定する。
   *
   * 検証のみ行い、文字列を返したり正規化したりしない。
   * 具体的な min / max と失敗時の意味は呼び出し側の Concept が所有する。
   * string.length と同様に UTF-16 code unit で数える。
   */
  hasTrimmedLengthBetween(value: unknown, min: number, max: number): value is string {
    if (typeof value !== 'string') {
      return false
    }

    const length = value.trim().length
    return length >= min && length <= max
  },
} as const

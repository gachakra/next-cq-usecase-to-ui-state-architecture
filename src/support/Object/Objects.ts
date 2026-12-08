/**
 * JavaScript object の構造・Property Presence を扱う domain-agnostic utility。
 */
export const Objects = {
  /**
   * string key の field を持つ object として検査可能かを判定する。
   *
   * @param value 検査対象の unknown value。
   * @returns null と Array を除く object なら true。field value は unknown のまま保持する。
   */
  isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object'
        && value !== null
        && !Array.isArray(value)
  },
} as const

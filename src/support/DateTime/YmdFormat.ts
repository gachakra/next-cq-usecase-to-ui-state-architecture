/**
 * 年 4 桁・月日各 2 桁の年月日を検査するときの対応形式。
 * 時刻や任意の書式 token を扱う format DSL ではなく、固定幅の年月日表現を列挙する。
 */
export const YmdFormat = {
  Hyphen:  'YYYY-MM-DD',
  Slash:   'YYYY/MM/DD',
  Compact: 'YYYYMMDD',
} as const

/**
 * isValidYmd が受け付ける固定幅の年月日形式。
 * literal string でも指定でき、省略時は YYYY-MM-DD を使用する。
 */
export type YmdFormat = typeof YmdFormat[keyof typeof YmdFormat]

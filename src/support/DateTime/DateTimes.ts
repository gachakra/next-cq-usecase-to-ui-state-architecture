import { YmdFormat } from '@/support/DateTime/YmdFormat'

// UTC の暦日計算に使う固定長。地域の local day の長さを表す定数ではない。
const millisecondsPerDay = 86_400_000

const ymdPatterns: Readonly<Record<YmdFormat, RegExp>> = {
  [YmdFormat.Hyphen]:  /^(\d{4})-(\d{2})-(\d{2})$/,
  [YmdFormat.Slash]:   /^(\d{4})\/(\d{2})\/(\d{2})$/,
  [YmdFormat.Compact]: /^(\d{4})(\d{2})(\d{2})$/,
}

/**
 * 日付・時刻の検査・変換・計算を行う domain-agnostic utility。
 * Domain / Form / transport の規則や、入力値の書き換えは所有しない。
 */
export const DateTimes = {

  /**
   * 指定形式（年は 0001〜9999）の Gregorian calendar の年月日として実在するか。
   *
   * format の default は YYYY-MM-DD。YYYY/MM/DD・YYYYMMDD も明示指定できる。
   * 年 4 桁・月日各 2 桁と区切りを厳密に検査し、trim は行わない。
   * 月日・閏年を数値で判定し、Date の繰り上がり、0〜99 年の補正、timezone に依存しない。
   * 空欄・不正日付・未対応形式は false とする。時刻・timezone を含む文字列は受け付けず、
   * 日付間の順序・業務上の妥当性は判断しない。
   */
  isValidYmd(value: string, format: YmdFormat = YmdFormat.Hyphen): boolean {

    const pattern = Object.hasOwn(ymdPatterns, format) ? ymdPatterns[format] : undefined
    const matched = pattern?.exec(value)

    // $ は末尾の改行直前にも一致するため、部分一致ではなく入力全体の一致を要求する。
    if (!matched || matched[0] !== value) {
      return false
    }

    const year = Number(matched[1])
    const month = Number(matched[2])
    const day = Number(matched[3])
    const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    const lastDay = daysInMonth[month - 1] ?? 0

    return year >= 1
        && day >= 1
        && day <= lastDay
  },

  /**
   * 実在する年月日を、その日付の UTC 00:00 を表す新しい Date へ変換する。
   * isValidYmd と同じ形式・年の範囲を受け、不正入力は繰り上げず RangeError にする。
   * 地域の timezone における時刻への変換ではなく、年月日の計算・表示用の表現とする。
   * 表示に Intl.DateTimeFormat を使う場合も timeZone: 'UTC' を明示する。
   */
  parseYmdAsUtcDate(value: string, format: YmdFormat = YmdFormat.Hyphen): Date {

    if (!DateTimes.isValidYmd(value, format)) {
      throw new RangeError(`Expected a valid ${format} calendar date.`)
    }

    const matched = ymdPatterns[format].exec(value)!
    return new Date(`${matched[1]}-${matched[2]}-${matched[3]}T00:00:00Z`)
  },

  /**
   * Date の時点を、指定 Formatter の timezone における YYYY-MM-DD の暦日へ変換する。
   *
   * timezone・locale は caller が所有し、Support では日本時間等を固定しない。
   * Gregorian calendar、latn 数字、numeric year と month / day を含む Formatter を要求する。
   * locale 固有の並び・区切りを使わず、formatToParts の年・月・日を固定幅に組み立てる。
   * Invalid Date や Formatter の契約違反は RangeError とする。
   */
  formatYmd(value: Date, formatter: Intl.DateTimeFormat): string {

    const options = formatter.resolvedOptions()
    if (options.calendar !== 'gregory'
          || options.numberingSystem !== 'latn'
          || options.year !== 'numeric'
          || options.month === undefined
          || options.day === undefined) {
      throw new RangeError('Expected Gregorian calendar, Latin digits, and numeric year/month/day.')
    }

    const parts = formatter.formatToParts(value)
    const year = parts.find(part => part.type === 'year')?.value
    const month = parts.find(part => part.type === 'month')?.value
    const day = parts.find(part => part.type === 'day')?.value

    if (!year || !month || !day) {
      throw new RangeError('Expected formatter to provide year, month, and day parts.')
    }

    return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  },

  /**
   * start から end までの UTC 暦日の日数差を返す。同日0、逆順は負数。
   * 各 Date の UTC 年月日で比較し、時刻部分・実行環境の timezone は計算へ含めない。
   * 入力 Date は変更せず、Invalid Date は RangeError にする。
   * 開始日を数える +1 や「N日間」という解釈は caller が所有する。
   */
  differenceInUtcCalendarDays(start: Date, end: Date): number {
    return (utcDayTimestamp(end) - utcDayTimestamp(start)) / millisecondsPerDay
  },
} as const

/**
 * UTC 00:00 の timestamp を求める。Date.UTC の0〜99年の補正を避け、元の Date は保つ。
 */
function utcDayTimestamp(value: Date): number {

  const timestamp = value.getTime()
  if (!Number.isFinite(timestamp)) {
    throw new RangeError('Expected a valid Date.')
  }

  const date = new Date(timestamp)
  return date.setUTCHours(
      0,
      0,
      0,
      0,
  )
}

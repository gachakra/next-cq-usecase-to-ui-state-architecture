/**
 * 現在時刻を東京の Gregorian 暦日へ変換するときに使う、UI 共通の Formatter。
 * ja-JP と Latin digits を固定し、DateTimes.formatYmd が年月日を取り出す。
 * UTC Date を使った既存の月日表示とは別の目的であり、SSR request / reactive state は保持しない。
 */
export const TokyoYmdFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone:        'Asia/Tokyo',
  calendar:        'gregory',
  numberingSystem: 'latn',
  year:            'numeric',
  month:           '2-digit',
  day:             '2-digit',
})

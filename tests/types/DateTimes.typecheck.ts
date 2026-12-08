import { DateTimes } from '@/support/DateTime/DateTimes'

// Nu tests/support/DateTimes.test.ts の型拒否 assertion。
// @ts-expect-error 任意の format DSL は contract に含めない。
DateTimes.isValidYmd('09/10/2026', 'DD/MM/YYYY')
// @ts-expect-error Object の継承 property も対応形式には含まれない。
DateTimes.isValidYmd('2026-10-09', 'toString')

DateTimes.isValidYmd('2026/10/09', 'YYYY/MM/DD')
DateTimes.isValidYmd('20261009', 'YYYYMMDD')

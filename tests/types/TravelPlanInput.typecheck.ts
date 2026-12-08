import type { TravelPlanInput } from '../../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/dto/TravelPlanInput'

// 全 Content 保存は省略 / 明示 undefined のどちらも説明なしとして受理する。
const basicInformation = {
  destinationRegionIds: ['shikoku'],
  endDate:         '2026-10-14',
  highlights:      [],
  startDate:       '2026-10-11',
  title:           '秋の旅',
} as const

const absent: TravelPlanInput = basicInformation
const noValue: TravelPlanInput = { ...basicInformation, description: undefined }
const concrete: TravelPlanInput = { ...basicInformation, description: '  補足  ' }
const unknownReturnDate: TravelPlanInput = { ...basicInformation, endDate: undefined }

const { endDate, ...withoutReturnDate } = basicInformation
// @ts-expect-error 帰着日未定でも、全 Content の項目として endDate は必須。
const missingReturnDate: TravelPlanInput = withoutReturnDate
// @ts-expect-error Transport null は endDate の内部表現にも使わない。
const nullReturnDate: TravelPlanInput = { ...basicInformation, endDate: null }

// @ts-expect-error Transport null を Application Input へ持ち込まない。
const transportNull: TravelPlanInput = { ...basicInformation, description: null }

// @ts-expect-error 基本情報保存は title だけの Rename とは別の Operation。
const renameOnly: TravelPlanInput = { title: '旅' }

// @ts-expect-error 未知の地域コードは行き先へ指定できない。
const invalidRegion: TravelPlanInput = { ...basicInformation, destinationRegionIds: ['unknown'] }

void [absent, noValue, concrete, unknownReturnDate, missingReturnDate, nullReturnDate, endDate, transportNull, renameOnly, invalidRegion]

import type { TravelPlan } from '../../src/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan'
import type { TravelPlanContent } from '../../src/contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanContent'

declare const content: TravelPlanContent
declare const plan: TravelPlan

// @ts-expect-error Content だけでは成立済み Plan の必須 ID を満たさない。
const missingIdentity: TravelPlan = content

// @ts-expect-error Domain Content は raw title を受理する Form / Application Input ではない。
const rawTitle: TravelPlanContent = { ...content, title: 'raw' }

// 現行 Scope では Content と ID で成立する。
const created: TravelPlan = { ...content, id: plan.id }

// @ts-expect-error raw string は検証済み ID ではない。
const rawId: TravelPlan = { ...content, id: 'raw' }

// @ts-expect-error Transport null は Domain Content へ持ち込まない。
const nullReturnDate: TravelPlanContent = { ...content, endDate: null }
// @ts-expect-error Transport null は Domain Content へ持ち込まない。
const nullDescription: TravelPlanContent = { ...content, description: null }

const { endDate, ...withoutReturnDate } = content
// @ts-expect-error 帰着日未定でも endDate は必須。
const missingReturnDate: TravelPlanContent = withoutReturnDate
const unknownReturnDate: TravelPlanContent = { ...content, endDate: undefined }
const noDescription: TravelPlanContent = { ...content, description: undefined }

void [missingIdentity, rawTitle, created, rawId, nullReturnDate, nullDescription,
  endDate, missingReturnDate, unknownReturnDate, noDescription]

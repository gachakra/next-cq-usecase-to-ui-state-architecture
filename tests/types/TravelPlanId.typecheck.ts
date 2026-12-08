import { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'

const rawId = '01a162e1-5b04-708d-b034-8f69ae651789'
const id: TravelPlanId = TravelPlanId.parse(rawId)
const text: string = id
void text

// @ts-expect-error runtime 検証なしの string は ID として扱わない。
const unvalidated: TravelPlanId = rawId
void unvalidated

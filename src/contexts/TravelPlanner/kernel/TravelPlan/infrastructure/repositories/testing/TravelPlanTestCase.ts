const testCases = ['empty', 'initial-error', 'refresh-error'] as const

export type TravelPlanTestCase = (typeof testCases)[number]

export function isTravelPlanTestCase(value: unknown): value is TravelPlanTestCase {
  return testCases.some((testCase) => testCase === value)
}

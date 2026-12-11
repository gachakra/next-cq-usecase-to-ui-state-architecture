import planSamples from '../../../../../../../../docs/ui-reference/plan-list/fixtures/sample-plans.json' with { type: 'json' }
import type { TravelPlanRepository } from '../../../domain/repositories/TravelPlanRepository'
import type { TravelPlanSummary } from '../../../domain/TravelPlanSummary'
import type { TravelPlanTestCase } from './TravelPlanTestCase'

const samplePlans: readonly TravelPlanSummary[] = planSamples.plans.map((plan) => ({
  id:         plan.referenceId,
  title:      plan.title,
  ready:      plan.status === '準備完了',
  startDate:  plan.startDate,
  endDate:    plan.endDate,
  regions:    plan.regions,
  visitNames: plan.visitNames,
}))

type FakeResponse = readonly TravelPlanSummary[] | Error

export class TravelPlanFakeDataSource implements TravelPlanRepository {

  readonly #responses: FakeResponse[]

  constructor(testCase: TravelPlanTestCase) {
    this.#responses = responsesFor(testCase)
  }

  /** Read 専用の開発 Scenario。通常 API への書込みに fallback しない。 */
  async create(): Promise<never> {
    throw new Error('Travel plan creation is not available in a list test scenario.')
  }

  /** List 用 Scenario のみ。Detail が通常 HTTP に暗黙 fallback することはない。 */
  async find(): Promise<never> {
    throw new Error('Travel plan detail is not available in a list test scenario.')
  }

  async list(signal?: AbortSignal): Promise<readonly TravelPlanSummary[]> {
    signal?.throwIfAborted()
    await waitForResponse(signal)
    signal?.throwIfAborted()

    const response = this.#responses[0]
    if (this.#responses.length > 1) {
      this.#responses.shift()
    }

    if (response instanceof Error) {
      throw response
    }
    return response
  }
}

function responsesFor(testCase: TravelPlanTestCase): FakeResponse[] {
  if (testCase === 'empty') {
    return [[]]
  }

  const unavailable = new Error('Test travel plan list unavailable')
  return testCase === 'initial-error'
      ? [unavailable, samplePlans]
      : [samplePlans, unavailable, unavailable, samplePlans]
}

function waitForResponse(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, 900)

    function abort() {
      clearTimeout(timer)
      reject(signal?.reason)
    }

    signal?.addEventListener('abort', abort, { once: true })
  })
}

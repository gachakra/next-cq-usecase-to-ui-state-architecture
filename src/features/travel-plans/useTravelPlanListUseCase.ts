'use client'

import { useState } from 'react'
import type { QueryOperation } from '@/query/QueryExecution'
import type { QueryInvocationOptions } from '@/query/QueryInvocationOptions'
import { createPlanListPreviewDataSource } from './createPlanListPreviewDataSource'
import type { PlanListPreviewScenario } from './planListPreviewScenario'
import type { TravelPlanSummary } from './TravelPlanSummary'

export type TravelPlanListQuery = QueryOperation<readonly TravelPlanSummary[]>

type ReadTravelPlans = (signal?: AbortSignal) => Promise<readonly TravelPlanSummary[]>

class TravelPlanListUseCase implements TravelPlanListQuery {

  readonly #readTravelPlans: ReadTravelPlans

  constructor(readTravelPlans: ReadTravelPlans) {
    this.#readTravelPlans = readTravelPlans
  }

  async execute(options?: QueryInvocationOptions): Promise<readonly TravelPlanSummary[]> {

    const signal = options?.signal
    signal?.throwIfAborted()

    const plans = await this.#readTravelPlans(signal)
    signal?.throwIfAborted()

    return plans
  }
}

/**
 * 同じシナリオの間は、試行回数を保持する取得元と UseCase を再利用する。
 */
export function useTravelPlanListUseCase(scenario: PlanListPreviewScenario): TravelPlanListQuery {

  const [composition, setComposition] = useState(
      () => composeTravelPlanListUseCase(scenario))

  if (composition.scenario !== scenario) {
    const nextComposition = composeTravelPlanListUseCase(scenario)
    setComposition(nextComposition)

    return nextComposition.useCase
  }

  return composition.useCase
}

function composeTravelPlanListUseCase(scenario: PlanListPreviewScenario) {
  return {
    scenario,
    useCase: new TravelPlanListUseCase(createPlanListPreviewDataSource(scenario)),
  }
}

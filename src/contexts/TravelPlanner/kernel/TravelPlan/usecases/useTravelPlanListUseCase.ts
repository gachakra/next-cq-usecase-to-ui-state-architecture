import { useState } from 'react'
import type { QueryUseCase } from '@/framework/cq-execution/usecases/QueryUseCase'
import type { QueryInvocationOptions } from '@/framework/cq-execution/usecases/QueryInvocationOptions'
import type { TravelPlanRepository } from '../domain/repositories/TravelPlanRepository'
import type { TravelPlanSummary } from '../domain/TravelPlanSummary'
import { useTravelPlanRepository } from '../providers/TravelPlanRepositoryProvider'

type TravelPlanListQuery = QueryUseCase<readonly TravelPlanSummary[]>

/**
 * 取得元へ中断を伝え、取得後に中断済みの一覧を返さない。
 */
class TravelPlanListUseCase implements TravelPlanListQuery {

  readonly #repository: TravelPlanRepository

  constructor(repository: TravelPlanRepository) {
    this.#repository = repository
  }

  async execute(options?: QueryInvocationOptions): Promise<readonly TravelPlanSummary[]> {

    const signal = options?.signal
    signal?.throwIfAborted()

    const plans = await this.#repository.list(signal)
    signal?.throwIfAborted()

    return plans
  }
}

/**
 * ページの Provider が保持する取得元で一覧 UseCase を組み立てる。
 */
export function useTravelPlanListUseCase(): TravelPlanListQuery {
  const repository = useTravelPlanRepository()
  const [useCase] = useState(() => new TravelPlanListUseCase(repository))

  return useCase
}

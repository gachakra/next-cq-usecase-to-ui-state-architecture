import type { QueryOperation } from '@/query/QueryExecution'
import type { QueryInvocationOptions } from '@/query/QueryInvocationOptions'
import type { TravelPlanRepository } from '../domain/repositories/TravelPlanRepository'
import type { TravelPlanSummary } from '../domain/TravelPlanSummary'

export type TravelPlanListQuery = QueryOperation<readonly TravelPlanSummary[]>

/**
 * 取得元へ中断を伝え、取得後に中断済みの一覧を返さない。
 */
export class TravelPlanListUseCase implements TravelPlanListQuery {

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

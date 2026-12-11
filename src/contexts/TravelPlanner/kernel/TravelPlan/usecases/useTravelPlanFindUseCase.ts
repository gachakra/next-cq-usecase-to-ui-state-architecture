import { useState } from 'react'
import type { TravelPlan } from '../domain/entities/TravelPlan'
import type { TravelPlanId } from '../domain/ids/TravelPlanId'
import type { TravelPlanRepository } from '../domain/repositories/TravelPlanRepository'
import type { QueryUseCase } from '@/framework/cq-execution/usecases/QueryUseCase'
import type { QueryInvocationOptions } from '@/framework/cq-execution/usecases/QueryInvocationOptions'
import { useTravelPlanRepository } from '../providers/TravelPlanRepositoryProvider'
import { TravelPlanFindUseCaseError } from './errors/TravelPlanFindUseCaseError'

/**
 * 単一 ID の基本情報取得。React / DOM を知らず、ID と Repository を固定した
 * imperative Application Operation として実行する。中断理由はそのまま伝える。
 */
class TravelPlanFindUseCase implements QueryUseCase<TravelPlan> {

  public constructor(
      private readonly repository: TravelPlanRepository,
      private readonly id: TravelPlanId,
  ) {}

  public async execute(options?: QueryInvocationOptions): Promise<TravelPlan> {
    const signal = options?.signal
    try {
      signal?.throwIfAborted()
      const plan = await this.repository.find(this.id, signal)
      signal?.throwIfAborted()
      return plan
    }
    catch (error) {
      signal?.throwIfAborted()
      throw TravelPlanFindUseCaseError.from(error)
    }
  }
}

/**
 * ID / provider identity に対応した UseCase を構成する。通常の render や暦日の更新
 * では同じ instance を維持し、取得対象が変わった render で新しい instance にする。
 * QueryExecution がその変更を Scope 切替として扱う。Effect で旧 ID の取得を開始しない。
 */
export function useTravelPlanFindUseCase(id: TravelPlanId): QueryUseCase<TravelPlan> {
  const repository = useTravelPlanRepository()
  const [current, setCurrent] = useState(() => ({
    repository,
    id,
    useCase: new TravelPlanFindUseCase(repository, id),
  }))

  if (current.repository !== repository || current.id !== id) {
    const next = { repository, id, useCase: new TravelPlanFindUseCase(repository, id) }
    setCurrent(next)
    return next.useCase
  }

  return current.useCase
}

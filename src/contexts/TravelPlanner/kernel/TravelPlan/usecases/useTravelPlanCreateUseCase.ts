import { UseCaseErrorTranslation } from '@/framework/error/UseCaseErrorTranslation'
import { TravelPlan } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan'
import type { TravelPlanRepository } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/repositories/TravelPlanRepository'
import { TravelPlanTitle } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle'
import { useState } from 'react'
import { useTravelPlanRepository } from '../providers/TravelPlanRepositoryProvider'
import type { TravelPlanInput } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/dto/TravelPlanInput'
import { TravelPlanCreateUseCaseError } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanCreateUseCaseError'
import type { CommandUseCase } from '@/framework/cq-execution/usecases/CommandUseCase'
import { DateTimes } from '@/support/DateTime/DateTimes'

/**
 * 旅行プランを作成する stateless な Application Operation。ID を生成せず、
 * 検証した基本情報を Repository へ渡して、一括確定した結果を返す。
 */
class TravelPlanCreateUseCase implements CommandUseCase<[input: TravelPlanInput], TravelPlan> {

  public constructor(private readonly repository: TravelPlanRepository) {}

  /**
   * Form を迂回する caller にも Application 入力契約を適用し、原因を保った Error に変換する。
   * Server の authoritative 検証を代替せず、React / Transport Schema には依存しない。
   */
  @UseCaseErrorTranslation(TravelPlanCreateUseCaseError.from)
  public async execute(input: TravelPlanInput): Promise<TravelPlan> {
    // Deferred: Visit 保存導入時に入力の分離と検証を復元する候補。
    // const { placeIdsToVisit, ...content } = input
    const content = input

    const title = TravelPlanTitle.parse(input.title)
    TravelPlan.assertValidDestinationRegions(content.destinationRegionIds)
    // TravelPlan.assertValidVisitPlaces(placeIdsToVisit)

    const hasInvalidEndDate = input.endDate !== undefined
        && (!DateTimes.isValidYmd(input.endDate) || input.startDate > input.endDate)

    if (!DateTimes.isValidYmd(input.startDate)
        || hasInvalidEndDate
        || input.highlights.some(value => value.length === 0)) {
      throw new TypeError('Invalid travel plan creation information.')
    }

    return await this.repository.create({ ...content, title })
  }
}

/**
 * current provider scope の Repository で作成操作を compose する。React DI は取得時だけ使う。UseCase の instance は既存 Ne の mount scope に従う。
 */
export function useTravelPlanCreateUseCase(): CommandUseCase<[input: TravelPlanInput], TravelPlan> {
  const repository = useTravelPlanRepository()
  const [useCase] = useState(() => new TravelPlanCreateUseCase(repository))
  return useCase
}

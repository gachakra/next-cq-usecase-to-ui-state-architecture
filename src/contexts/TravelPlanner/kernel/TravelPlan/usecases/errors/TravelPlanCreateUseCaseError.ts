import {
  TravelPlanRepositoryError,
  TravelPlanRepositoryErrorCode,
} from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError'
import { TravelPlanUseCaseErrorDefinitions } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanUseCaseErrorDefinitions'
import { UseCaseError } from '@/framework/error/UseCaseError'
import type { UseCaseErrorOptions } from '@/framework/error/UseCaseErrorOptions'
import { Errors } from '@/support/Error/Errors'
import { TravelPlanInvariantError, TravelPlanInvariantErrorCode } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError'

/**
 * 共通定義から選ぶ、作成操作が公開する browser-safe な failure category。
 */
export const TravelPlanCreateUseCaseErrorCode = {
  InvalidInformation: TravelPlanUseCaseErrorDefinitions.InvalidInformation.code,
  InvalidTitle:       TravelPlanUseCaseErrorDefinitions.InvalidTitle.code,
  Unavailable:        TravelPlanUseCaseErrorDefinitions.CreateUnavailable.code,
  Unexpected:         TravelPlanUseCaseErrorDefinitions.CreateUnexpected.code,
} as const

/**
 * 作成 failure category の literal union。
 */
export type TravelPlanCreateUseCaseErrorCode =
    typeof TravelPlanCreateUseCaseErrorCode[
        keyof typeof TravelPlanCreateUseCaseErrorCode
        ]

/**
 * 作成の失敗を Application の意味と安全な文言へ変換し、元の cause / trace を保持する。
 */
export class TravelPlanCreateUseCaseError extends UseCaseError<TravelPlanCreateUseCaseErrorCode> {

  private constructor(options: UseCaseErrorOptions<TravelPlanCreateUseCaseErrorCode>) {
    super(options)
  }

  /**
   * Context の Repository / 入力エラーをこの操作の failure として解釈する。
   */
  public static from(error: unknown): TravelPlanCreateUseCaseError {
    if (error instanceof TravelPlanCreateUseCaseError) {
      return error
    }
    const traceId = Errors.extractTraceId(error)

    if (
        error instanceof TravelPlanInvariantError
        && error.code === TravelPlanInvariantErrorCode.InvalidDestinationRegions
    ) {
      return new TravelPlanCreateUseCaseError({
        ...TravelPlanUseCaseErrorDefinitions.InvalidInformation,
        cause: error,
        traceId,
      })
    }
    if (error instanceof TravelPlanInvariantError
        && error.code === TravelPlanInvariantErrorCode.InvalidTitleLength) {
      return new TravelPlanCreateUseCaseError({
        ...TravelPlanUseCaseErrorDefinitions.InvalidTitle,
        cause: error,
        traceId,
      })
    }
    if (
        error instanceof TypeError
        || (error instanceof TravelPlanRepositoryError
            && error.code === TravelPlanRepositoryErrorCode.InvalidRequest)
    ) {
      return new TravelPlanCreateUseCaseError({
        ...TravelPlanUseCaseErrorDefinitions.InvalidInformation,
        cause: error,
        traceId,
      })
    }

    if (error instanceof TravelPlanRepositoryError && error.code === TravelPlanRepositoryErrorCode.Unavailable) {
      return new TravelPlanCreateUseCaseError({
        ...TravelPlanUseCaseErrorDefinitions.CreateUnavailable,
        cause: error,
        traceId,
      })
    }
    return new TravelPlanCreateUseCaseError({
      ...TravelPlanUseCaseErrorDefinitions.CreateUnexpected,
      cause: error,
      traceId,
    })
  }
}

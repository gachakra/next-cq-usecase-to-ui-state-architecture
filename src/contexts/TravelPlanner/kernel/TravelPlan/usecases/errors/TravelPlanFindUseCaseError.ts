import { UseCaseError } from '@/framework/error/UseCaseError'
import type { UseCaseErrorOptions } from '@/framework/error/UseCaseErrorOptions'
import {
  TravelPlanRepositoryError,
  TravelPlanRepositoryErrorCode,
} from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError'
import { TravelPlanUseCaseErrorDefinitions } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanUseCaseErrorDefinitions'
import { Errors } from '@/support/Error/Errors'

/**
 * 共通定義から選ぶ、TravelPlanFindUseCase が公開する Application failure category。
 */
export const TravelPlanFindUseCaseErrorCode = {

  InvalidData: TravelPlanUseCaseErrorDefinitions.InvalidData.code,
  NotFound:    TravelPlanUseCaseErrorDefinitions.NotFound.code,
  Unavailable: TravelPlanUseCaseErrorDefinitions.FindUnavailable.code,
  Unexpected:  TravelPlanUseCaseErrorDefinitions.FindUnexpected.code,
} as const

/**
 * TravelPlanFindUseCaseErrorCode が取り得る値。
 */
export type TravelPlanFindUseCaseErrorCode =
    typeof TravelPlanFindUseCaseErrorCode[
        keyof typeof TravelPlanFindUseCaseErrorCode
        ]

/**
 * Find の Repository failure を Application の意味と安全な文言に変換する。
 * Infrastructure の詳細を UI に漏らさず、cause / traceId は維持する。
 */
export class TravelPlanFindUseCaseError extends UseCaseError<TravelPlanFindUseCaseErrorCode> {

  private constructor(options: UseCaseErrorOptions<TravelPlanFindUseCaseErrorCode>) {
    super(options)
  }

  /**
   * 下位 failure を Find の意味に変換する。変換済み instance は再生成しない。
   */
  public static from(error: unknown): TravelPlanFindUseCaseError {

    if (error instanceof TravelPlanFindUseCaseError) {
      return error
    }
    const traceId = Errors.extractTraceId(error)

    if (error instanceof TravelPlanRepositoryError) {
      if (error.code === TravelPlanRepositoryErrorCode.NotFound) {
        return new TravelPlanFindUseCaseError({
          ...TravelPlanUseCaseErrorDefinitions.NotFound,
          cause: error,
          traceId,
        })
      }

      if (error.code === TravelPlanRepositoryErrorCode.InvalidResponse) {
        return new TravelPlanFindUseCaseError({
          ...TravelPlanUseCaseErrorDefinitions.InvalidData,
          cause: error,
          traceId,
        })
      }

      if (error.code === TravelPlanRepositoryErrorCode.Unavailable) {
        return new TravelPlanFindUseCaseError({
          ...TravelPlanUseCaseErrorDefinitions.FindUnavailable,
          cause: error,
          traceId,
        })
      }
    }

    return new TravelPlanFindUseCaseError({
      ...TravelPlanUseCaseErrorDefinitions.FindUnexpected,
      cause: error,
      traceId,
    })
  }
}

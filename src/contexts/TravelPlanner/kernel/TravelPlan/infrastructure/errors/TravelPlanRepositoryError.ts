import { RepositoryError } from '@/framework/error/RepositoryError'
import { HttpStatus } from '@/support/Http/HttpStatus'
import { ApiRequestSchemaContractError } from '@/support/Http/errors/ApiRequestSchemaContractError'
import { ApiResponseSchemaContractError } from '@/support/Http/errors/ApiResponseSchemaContractError'
import { HttpApiError } from '@/support/Http/errors/HttpApiError'
import { ApiResponseMappingError } from '@/support/Http/errors/ApiResponseMappingError'
import { TravelPlanInvariantError, TravelPlanInvariantErrorCode } from '../../domain/errors/TravelPlanInvariantError'

/**
 * TravelPlanRepository adapter が通知する infrastructure failure category。
 */
export const TravelPlanRepositoryErrorCode = {
  InvalidRequest:  'INVALID_TRAVEL_PLAN_REQUEST',
  InvalidResponse: 'INVALID_TRAVEL_PLAN_RESPONSE',
  NotFound:        'TRAVEL_PLAN_NOT_FOUND',
  Unavailable:     'TRAVEL_PLAN_UNAVAILABLE',
  Unexpected:      'TRAVEL_PLAN_REPOSITORY_UNEXPECTED',
} as const

/**
 * TravelPlanRepositoryErrorCode が取り得る値。
 */
export type TravelPlanRepositoryErrorCode =
    typeof TravelPlanRepositoryErrorCode[
        keyof typeof TravelPlanRepositoryErrorCode
        ]

/**
 * TravelPlanRepository adapter の failure。HTTP / Schema の詳細をここで閉じ込め、
 * Concrete UseCase が Repository vocabulary に Application meaning を与える。
 */
export class TravelPlanRepositoryError extends RepositoryError<TravelPlanRepositoryErrorCode> {

  protected constructor(
      code: TravelPlanRepositoryErrorCode,
      message: string,
      cause: unknown,
  ) {
    super(
        code,
        message,
        cause
    )
  }

  /**
   * technical ApiError を TravelPlan Repository の意味へ変換する。
   *
   * 既に変換済みなら同じ instance を返す。その他は全て original failure を cause に
   * 保持し、HttpApiError の status と schema violation の方向を区別する。
   */
  public static from(error: unknown): TravelPlanRepositoryError {
    if (error instanceof TravelPlanRepositoryError) {
      return error
    }

    // Mapping 段階と既知の Domain invariant の両方を識別する。
    // 任意の native Error や cause chain 内の違反を不正な応答と決めつけない。
    if (error instanceof ApiResponseMappingError) {
      const cause = error.cause
      if (cause instanceof TravelPlanInvariantError
          && (cause.code === TravelPlanInvariantErrorCode.InvalidTitleLength
              || cause.code === TravelPlanInvariantErrorCode.InvalidDestinationRegions)) {
        return new TravelPlanRepositoryError(
            TravelPlanRepositoryErrorCode.InvalidResponse,
            'The travel plan response could not be reconstructed.',
            error,
        )
      }
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.Unexpected,
          'Unexpected failure in travel plan response mapping.',
          error,
      )
    }

    if (error instanceof ApiResponseSchemaContractError) {
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.InvalidResponse,
          'The travel plan response did not match the transport contract.',
          error,
      )
    }

    if (error instanceof HttpApiError && error.status === HttpStatus.NotFound) {
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.NotFound,
          'The requested travel plan does not exist.',
          error,
      )
    }

    // 成功 status の JSON decode failure は読み込めない応答として扱う。
    if (error instanceof HttpApiError
        && error.status !== undefined
        && error.status >= 200
        && error.status < 300) {
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.InvalidResponse,
          'The travel plan response could not be decoded.',
          error,
      )
    }

    if (error instanceof HttpApiError
        && error.status !== undefined
        && error.status >= 500) {
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.Unavailable,
          'The travel plan service is unavailable.',
          error,
      )
    }

    if (error instanceof ApiRequestSchemaContractError) {
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.InvalidRequest,
          'The travel plan request did not match the transport contract.',
          error,
      )
    }

    if (error instanceof HttpApiError && error.status === HttpStatus.UnprocessableEntity) {
      return new TravelPlanRepositoryError(
          TravelPlanRepositoryErrorCode.InvalidRequest,
          'The travel plan service rejected the requested information.',
          error,
      )
    }

    return new TravelPlanRepositoryError(
        TravelPlanRepositoryErrorCode.Unexpected,
        'Unexpected failure in the travel plan repository.',
        error,
    )
  }
}

import type { TraceId } from '@/support/Tracing/TraceId'
import { ApiError } from '@/support/Http/errors/ApiError'

/**
 * HTTP response data の同期 mapping における technical failure。
 * original thrown value と同じ応答の trace を保持する。InvalidResponse を意味せず、
 * Concrete RepositoryError が cause を解釈する。元 Error は変更しない。
 */
export class ApiResponseMappingError extends ApiError {

  public readonly traceId: TraceId | undefined

  public constructor(cause: unknown, traceId: TraceId | undefined) {
    super('API response mapping failed.', cause)
    this.traceId = traceId
  }
}

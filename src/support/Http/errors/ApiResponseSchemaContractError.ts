import type { ZodError } from 'zod'
import type { TraceId } from '@/support/Tracing/TraceId'

import { ApiError } from '@/support/Http/errors/ApiError'

/**
 * HTTP response が Context 指定の response contract に違反したことを表す。
 *
 * 通信自体は成功している可能性があるため HttpApiError と区別する。original
 * ZodError instance を cause に保持し、同じ HTTP 応答の traceId を併せて
 * Context Infrastructure の意味変換へ渡す。cause 自身の書換えは行わない。
 */
export class ApiResponseSchemaContractError extends ApiError {
  public readonly traceId: TraceId | undefined

  public constructor(cause: ZodError, traceId: TraceId | undefined) {
    super('API response schema contract was violated.', cause)
    this.traceId = traceId
  }
}

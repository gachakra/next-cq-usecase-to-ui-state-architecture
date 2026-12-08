import type { ZodError } from 'zod'

import { ApiError } from '@/support/Http/errors/ApiError'

/**
 * HTTP response が Context 指定の response contract に違反したことを表す。
 *
 * 通信自体は成功している可能性があるため HttpApiError と区別する。original
 * ZodError を cause に保持し、Context Infrastructure の意味変換へ渡す。
 */
export class ApiResponseSchemaContractError extends ApiError {
  public constructor(cause: ZodError) {
    super('API response schema contract was violated.', cause)
  }
}

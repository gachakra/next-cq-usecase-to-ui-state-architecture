import type { ZodError } from 'zod'

import { ApiError } from '@/support/Http/errors/ApiError'

/**
 * 送信候補の body が Context 指定の request contract に違反したことを表す。
 *
 * HttpApiClient はこの Error を HTTP transport の実行前に投げる。診断に必要な
 * original ZodError は cause に保持し、Application Meaning は付与しない。
 */
export class ApiRequestSchemaContractError extends ApiError {
  public constructor(cause: ZodError) {
    super('API request schema contract was violated.', cause)
  }
}

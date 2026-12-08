import { ApiError } from '@/support/Http/errors/ApiError'

/**
 * HTTP transport が失敗したことを表す technical Error。
 *
 * status は transport が報告した任意の number を保持する。$fetch / ofetch 等の
 * concrete Error は cause に残し、Context にはその型への依存を要求しない。
 */
export class HttpApiError extends ApiError {

  public readonly status?: number

  public constructor(cause: unknown, status?: number) {
    super('HTTP API request failed.', cause)
    this.status = status
  }
}

import { AppError } from '@/framework/error/AppError'
import { UseCaseError } from '@/framework/error/UseCaseError'
import type { TraceId } from '@/support/Tracing/TraceId'

const unexpectedErrorMessage = '予期しないエラーが発生しました。'

/**
 * UI boundary で安全に表示できる AppError。
 *
 * 同一 runtime に存在する UseCaseError を `UiError.from()` で UI 表現へ変換する。
 * 予期しない Error の technical message / stack は UI に公開せず generic message へ
 * fallback する。Nuxt/H3 の hydration payload は Ne の契約ではない。
 */
export class UiError extends AppError {

  public readonly code?: string

  public readonly userMessage: string

  private constructor(
      userMessage: string,
      options: {
        readonly cause?: unknown
        readonly code?: string
        readonly traceId?: TraceId
      } = {},
  ) {
    super({
      cause:   options.cause,
      message: userMessage,
      traceId: options.traceId,
    })
    this.code = options.code
    this.userMessage = userMessage
  }

  /**
   * Application / runtime failure を安全な UI Error へ正規化する。
   *
   * - UiError はそのまま返す。
   * - direct UseCaseError は自身の UI-safe userMessage を利用する。
   * - その他の Error / unknown は内部情報を表示せず generic message へ fallback する。
   */
  public static from(error: unknown): UiError {
    if (error instanceof UiError) {
      return error
    }

    if (error instanceof UseCaseError) {
      return new UiError(
          error.userMessage,
          {
            cause:   error,
            code:    error.code,
            traceId: error.traceId,
          },
      )
    }

    return new UiError(
        unexpectedErrorMessage,
        { cause: error },
    )
  }
}

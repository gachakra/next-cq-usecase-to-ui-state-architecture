import { AppError } from '@/framework/error/AppError'
import { Errors } from '@/support/Error/Errors'

/**
 * Repository 境界で共通する任意採用の Framework Error 契約。
 *
 * 下位 failure を cause に保持し、traceId を連鎖から引き継ぐ。
 * HTTP status・Schema violation の解釈、Repository 固有の code / 診断 message、
 * Application Meaning への変換はここへ集約しない。各 Concrete RepositoryError の
 * from() が下位 Error をそれぞれの Repository vocabulary へ翻訳する。
 *
 * Concrete RepositoryErrorの意味分類・Repository Portの所有はContext側に残す。
 */
export abstract class RepositoryError<Code extends string = string> extends AppError {

  /** UseCaseErrorとは異なるRepository boundaryを型で識別する。runtime fieldは生成しない。 */
  private declare readonly __repositoryErrorBrand: void

  public readonly code: Code

  protected constructor(
      code: Code,
      message: string,
      cause: unknown
  ) {
    super({
      message,
      cause,
      traceId: Errors.extractTraceId(cause),
    })
    this.code = code
  }
}

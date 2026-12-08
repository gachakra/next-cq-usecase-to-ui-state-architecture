import type { RepositoryError } from '@/framework/error/RepositoryError'
import { ErrorTranslation } from '@/framework/error/internal/ErrorTranslation'

/**
 * Repository adapter methodで捕捉したtechnical failureを、Concrete RepositoryErrorへ変換する。
 *
 * HTTP status / Schema failureの分類は指定されたfrom(error)が所有する。
 * 変換結果をRepositoryErrorへ制約し、UseCaseError変換関数の誤指定を型エラーにする。
 * Repository PortやContext固有のError codeはFrameworkへ移さない。
 *
 * 標準Method Decoratorを使用し、下位のoriginal cause・traceIdはConcrete Errorへ委譲する。
 */
export function RepositoryErrorTranslation(convert: (error: unknown) => RepositoryError) {
  return ErrorTranslation(convert)
}

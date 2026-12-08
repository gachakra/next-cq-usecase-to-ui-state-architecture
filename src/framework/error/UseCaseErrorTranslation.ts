import type { UseCaseError } from '@/framework/error/UseCaseError'
import { ErrorTranslation } from '@/framework/error/internal/ErrorTranslation'

/**
 * UseCase methodで捕捉したlower-level failureを、指定されたConcrete UseCaseErrorへ変換する。
 *
 * Decorator自身はApplication Meaningを解釈しない。渡すfrom(error)が分類を所有する。
 * 変換結果をUseCaseErrorに制約し、RepositoryError用のfrom関数の取り違えを型エラーにする。
 * 他方、decorated methodそのものがUseCaseであることはTypeScriptでは証明できない。
 *
 * 標準Method Decoratorを使用する。UseCaseからVue/Nuxt Reactive APIへの依存を増やさない。
 */
export function UseCaseErrorTranslation(convert: (error: unknown) => UseCaseError) {
  return ErrorTranslation(convert)
}

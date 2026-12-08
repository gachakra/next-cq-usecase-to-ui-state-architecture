import type { AppError } from '@/framework/error/AppError'

/**
 * Context-owned from(error) を呼ぶ前後の機械的な例外捕捉だけを共通化する。
 *
 * - 変換元はunknown、変換先はAppErrorに限定する。
 * - この内部DecoratorはErrorの分類・message・traceId・cause chainを解釈しない。
 * - 標準TypeScript Method Decorator契約（value / context）を使用する。context は適用先を Method に制約するために保持する。
 * - 同期throwと、通常のasync methodが返すnative Promiseのrejectionを変換する。
 * - 引数・this・正常完了値と同期戻り値を維持する。Promiseはcatchを接続した新しいPromiseを返す。
 *
 * RuntimeではmethodがPromise以外のthenableを返す設計は対象外とする。
 * 現在のUseCase/Repositoryの非同期契約はPromiseであり、汎用Interceptorを先取りしない。
 * この内部APIを直接Contextからimportせず、型付きの公開Decoratorを選択する。
 *
 * @param convert Concrete Errorの意味変換。必ずAppErrorを返す契約。
 */
export function ErrorTranslation<ErrorType extends AppError>(
    convert: (error: unknown) => ErrorType,
) {

  return function<This, Args extends unknown[], Output>(
      originalMethod: (this: This, ...args: Args) => Output,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Method 以外への適用を型で拒否するために必要。
      _context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => Output>,
  ): (this: This, ...args: Args) => Output {

    return function(this: This, ...args: Args): Output {
      try {
        const result = originalMethod.apply(this, args)

        if (result instanceof Promise) {
          // Promise rejectionだけを変換する。Successの値やcauseは再生成しない。
          return result.catch((error: unknown): never => {
            throw convert(error)
          }) as Output
        }

        return result
      }
      catch (error) {
        // 同期methodや、Promiseを返す前に投げたfailureを変換する。
        throw convert(error)
      }
    }
  }
}

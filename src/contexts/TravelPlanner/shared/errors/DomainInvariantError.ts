import { AppError } from '@/framework/error/AppError'

/**
 * TravelPlanner Context 内の Domain が型付き値の不変条件違反を通知する Error。
 * code の意味と判定は各 Domain が所有し、UseCase が操作に応じた公開 Error へ変換する。
 * message の文字列で分類せず、userMessage や HTTP status は持たせない。
 */
export class DomainInvariantError extends AppError {

  public readonly code: string = 'domain-invariant-violation'

  public constructor(code: string, message: string) {
    super({ message })
    this.code = code
  }
}

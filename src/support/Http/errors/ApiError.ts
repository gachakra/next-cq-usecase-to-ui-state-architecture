/**
 * API communication boundary の domain-agnostic technical failure。
 *
 * Application Meaning を持つ AppError とは別階層に置く。Context Infrastructure が
 * この failure を解釈して AppError へ変換するまで、transport の詳細は UI に渡さない。
 */
export abstract class ApiError extends Error {

  public declare cause: unknown

  protected constructor(message: string, cause: unknown) {
    super(message, { cause })
    this.name = new.target.name
  }
}

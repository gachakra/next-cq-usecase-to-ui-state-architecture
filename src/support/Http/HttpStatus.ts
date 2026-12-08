/**
 * アプリケーション内で意味を持って参照する HTTP status の定数集合。
 *
 * 外部 response に現れる status の網羅型ではない。HttpApiError.status は
 * 未知の status も保持できるよう number のまま扱う。
 */
export const HttpStatus = {
  BadRequest:          400,
  NotFound:            404,
  Conflict:            409,
  UnprocessableEntity: 422,
  InternalServerError: 500,
} as const

/**
 * このコードベースで名前を付けて参照する HTTP status。
 */
export type HttpStatus =
    typeof HttpStatus[
        keyof typeof HttpStatus
        ]

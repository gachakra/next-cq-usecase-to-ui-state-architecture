import type { TraceId } from '@/support/Tracing/TraceId'

/**
 * Application-defined Error の最上位 abstraction。
 *
 * native Error の message / cause / stack semantics を維持しながら、Application Error に
 * 共通する code / traceId shape を定義する。code / traceId は Error category によって
 * internal value の場合があり、AppError 全体では browser-safe を保証しない。
 *
 * UI-facing message や browser-safe invariant は AppError の責務ではなく、
 * UseCaseError / UiError 等の具体的な boundary が定義する。
 */
export abstract class AppError extends Error {

  /**
   * native Error semanticsを維持するError message。
   *
   * AppError全体ではbrowser-safeやUI表示可能であることを保証しない。
   */
  public declare message: string

  /**
   * このAppErrorへ至ったoriginal failure。
   *
   * Errorをboundaryごとに変換してもdiagnostic chainを辿れるよう、native Error causeとして保持する。
   */
  public declare cause?: unknown

  /**
   * Application-defined Error categoryを機械的に識別するcode。
   *
   * Error categoryによっては存在せず、AppError全体ではbrowser-safeを保証しない。
   */
  public abstract readonly code?: string

  /**
   * request / operation / distributed traceを相関付けるidentifier。
   *
   * 個別Error eventのidentifierではなく、Error categoryによっては存在しない。
   */
  public readonly traceId?: TraceId

  protected constructor(options: {
    readonly cause?: unknown
    readonly message: string
    readonly traceId?: TraceId
  }) {
    super(options.message, { cause: options.cause })
    this.name = new.target.name
    this.traceId = options.traceId
  }
}

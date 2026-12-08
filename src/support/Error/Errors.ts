import { Objects } from '@/support/Object/Objects'
import { Strings } from '@/support/String/Strings'
import { TraceId } from '@/support/Tracing/TraceId'

/**
 * Error / error-like value の technical structure を検査する domain-agnostic utility。
 *
 * UseCase 固有の code や UI 表示用 message の意味付けは行わず、cause、native message、
 * transport data、traceId といった汎用的な構造だけを扱う。
 */
export const Errors = {

  /**
   * native Error の cause chain を循環せずに先頭から順に返す。
   *
   * @param error chain の起点となる Error。
   * @returns 起点を含む外側から内側への Error sequence。
   */
  causeChain(error: Error): readonly Error[] {

    const chain: Error[] = []
    const visited = new Set<Error>()
    let current: Error | undefined = error

    while (current !== undefined && !visited.has(current)) {
      chain.push(current)
      visited.add(current)
      current = current.cause instanceof Error
          ? current.cause
          : undefined
    }

    return chain
  },

  /**
   * native Error、transport data、cause から diagnostic message を抽出する。
   *
   * @param error 検査する Error、error-like object、または string。
   * @returns 最初に見つかった trim 済みの非空 message。存在しなければ undefined。
   */
  extractMessage(error: unknown): string | undefined {
    return extractMessageRecursively(error, new Set<object>())
  },

  /**
   * Error と transport data の入れ子、および cause chain から trace identifier を抽出する。
   *
   * ofetch の FetchError.data には H3 response body 全体が入り、その中の data に
   * traceId がある場合も探索する。
   *
   * @param error traceId を探索する Error または error-like object。
   * @returns 最初に見つかった有効な TraceId。存在しなければ undefined。
   */
  extractTraceId(error: unknown): TraceId | undefined {
    return extractTraceIdRecursively(error, new Set<object>())
  },
} as const

function extractMessageRecursively(
    error: unknown,
    visited: Set<object>,
): string | undefined {
  if (typeof error === 'string') {
    return Strings.trimNonEmptyOrUndefined(error)
  }

  if (!Objects.isRecord(error) || visited.has(error)) {
    return undefined
  }

  visited.add(error)

  const message = Strings.trimNonEmptyOrUndefined(error.message)

  if (message !== undefined) {
    return message
  }

  if (Objects.isRecord(error.data)) {
    const dataMessage = Strings.trimNonEmptyOrUndefined(error.data.message)

    if (dataMessage !== undefined) {
      return dataMessage
    }
  }

  return extractMessageRecursively(error.cause, visited)
}

function extractTraceIdRecursively(
    error: unknown,
    visited: Set<object>,
): TraceId | undefined {
  if (!Objects.isRecord(error) || visited.has(error)) {
    return undefined
  }

  visited.add(error)

  const traceId = TraceId.tryParse(error.traceId)

  if (traceId !== undefined) {
    return traceId
  }

  const dataTraceId = extractTraceIdRecursively(error.data, visited)

  if (dataTraceId !== undefined) {
    return dataTraceId
  }

  return extractTraceIdRecursively(error.cause, visited)
}

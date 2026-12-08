import type { TraceId } from '@/support/Tracing/TraceId'

/**
 * Application-level UseCase Error を構築するための共通情報。
 *
 * UseCaseError は UI / browser boundary へ公開され得る Application Error なので、
 * `code`、`userMessage`、`traceId` は browser-safe な値だけを指定する。
 *
 * - `code`: client に公開可能な stable Application Error code。
 * - `userMessage`: UI に表示可能な message。
 * - `traceId`: secret や内部情報を含まない opaque correlation identifier。
 *
 * `message`、`cause`、`metadata` は diagnostics / internal information であり、
 * browser-safe を前提にしない。Query SSR payload へは自動的に公開しない。
 */
export interface UseCaseErrorOptions<Code extends string> {

  readonly cause?: unknown

  readonly code: Code

  readonly message: string

  readonly metadata?: Readonly<Record<string, unknown>>

  readonly traceId?: TraceId

  readonly userMessage: string
}

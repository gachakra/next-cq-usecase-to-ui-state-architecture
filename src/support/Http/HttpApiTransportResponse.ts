import type { TraceId } from '@/support/Tracing/TraceId'

/**
 * 正常に decode された一つの HTTP 応答と、その応答の診断用 Identity。
 * Body の Schema Validation が完了したことは意味しない。
 * traceId は必ず項目として存在し、Header が欠落または受理不能なら undefined。
 * native Response / ofetch 固有の型や全 Header を Client へ持ち込まない。
 */
export interface HttpApiTransportResponse {

  readonly body: unknown

  readonly traceId: TraceId | undefined
}

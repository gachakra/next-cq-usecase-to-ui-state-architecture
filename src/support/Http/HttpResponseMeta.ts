import type { TraceId } from '@/support/Tracing/TraceId'

/**
 * 一つの HTTP 応答に対応する診断情報。
 * traceId は必須項目で、Header を取得できない場合は undefined。
 * 全 Header や framework 固有の Response は公開しない。
 */
export interface HttpResponseMeta {
  readonly traceId: TraceId | undefined
}

import type { HttpApiTransport } from './HttpApiClient'
import { HttpMethod } from './HttpMethod'
import { TraceId } from '@/support/Tracing/TraceId'

/**
 * native fetch を Promise-based transport に適応する。
 * JSON serialization / parsing、HTTP status、server trace を扱うが schema は選ばない。
 * 正常 decode 時にも Body とその応答の traceId を対応付けて返す。
 * 自動 retry は行わない。成功した POST の再発行を transport が判断してはならない。
 */
export function createFetchTransport(fetchRequest: typeof fetch = fetch): HttpApiTransport {
  return async (request, options) => {
    options.signal?.throwIfAborted()
    const response = await fetchRequest(request, {
      cache:  'no-store',
      method: options.method ?? HttpMethod.Get,
      signal: options.signal,
      ...(options.body === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(options.body),
      }),
    })
    options.signal?.throwIfAborted()

    const traceId = TraceId.tryParse(response.headers.get('x-trace-id'))
    if (!response.ok) {
      // 非成功 status を JSON の有無で隠さない。応答の内部診断文言も取り込まない。
      throw Object.assign(new Error(`HTTP ${response.status}`), {
        status: response.status,
        traceId,
      })
    }

    try {
      const body: unknown = await response.json()
      options.signal?.throwIfAborted()
      return { body, traceId }
    }
    catch (error) {
      options.signal?.throwIfAborted()
      throw Object.assign(new Error('HTTP response JSON could not be read.', { cause: error }), {
        status: response.status,
        traceId,
      })
    }
  }
}

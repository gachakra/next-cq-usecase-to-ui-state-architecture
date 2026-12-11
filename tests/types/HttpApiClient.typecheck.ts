import { z } from 'zod'
import type { HttpApiClient, HttpApiTransport } from '@/support/Http/HttpApiClient'
import type { HttpApiTransportResponse } from '@/support/Http/HttpApiTransportResponse'
import { HttpMethod } from '@/support/Http/HttpMethod'

export async function verifyHttpApiContract(client: HttpApiClient, signal: AbortSignal) {
  const schema = z.string().transform(value => ({ title: value }))
  const result = await client.request('/plans', {
    body: 'title', method: HttpMethod.Post, requestSchema: schema,
    responseSchema: z.object({ count: z.coerce.number() }), signal,
  })
  const count: number = result.count
  void count
  // @ts-expect-error body は schema.output でなく schema.input。
  await client.request('/plans', { body: { title: 'title' }, requestSchema: schema })
  // @ts-expect-error schema のない応答は unknown。
  const unvalidated: number = await client.request('/plans')
  void unvalidated
  // @ts-expect-error 未知の method は許可しない。
  await client.request('/plans', { method: 'INVALID' })
}


export function verifyTransportResponseContract(response: HttpApiTransportResponse) {
  const transport: HttpApiTransport = async () => ({ body: null, traceId: undefined })
  // @ts-expect-error traceId は値がなくても項目自体は必須。
  const missingTrace: HttpApiTransport = async () => ({ body: null })
  // @ts-expect-error traceId は検証済み TraceId であり任意の string ではない。
  const invalidTrace: HttpApiTransport = async () => ({ body: null, traceId: 'unchecked' })
  // @ts-expect-error Body は unknown。
  const body: string = response.body
  // @ts-expect-error Response metadata は読み取り専用。
  response.traceId = undefined
  void [transport, missingTrace, invalidTrace, body]
}

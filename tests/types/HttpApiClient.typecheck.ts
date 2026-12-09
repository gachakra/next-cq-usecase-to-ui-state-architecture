import { z } from 'zod'
import type { HttpApiClient } from '@/support/Http/HttpApiClient'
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

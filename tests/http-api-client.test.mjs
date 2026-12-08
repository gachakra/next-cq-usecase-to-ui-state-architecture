import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test, mock } from 'node:test'
import { z, ZodError } from 'zod'

const root = new URL('../src/', import.meta.url)
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(root.href)) {
      const base = specifier.startsWith('@/') ? new URL(specifier.slice(2), root)
          : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : undefined
      if (base && existsSync(new URL(base.href + '.ts'))) {
        return nextResolve(base.href + '.ts', context)
      }
    }
    return nextResolve(specifier, context)
  },
})
const { HttpApiClient } = await import('../src/support/Http/HttpApiClient.ts')
const { HttpMethod } = await import('../src/support/Http/HttpMethod.ts')
const { HttpErrors } = await import('../src/support/Http/HttpErrors.ts')
const { createFetchTransport } = await import('../src/support/Http/createFetchTransport.ts')
const { ApiError } = await import('../src/support/Http/errors/ApiError.ts')
const { ApiRequestSchemaContractError } = await import('../src/support/Http/errors/ApiRequestSchemaContractError.ts')
const { ApiResponseSchemaContractError } = await import('../src/support/Http/errors/ApiResponseSchemaContractError.ts')
const { HttpApiError } = await import('../src/support/Http/errors/HttpApiError.ts')
const { AppError } = await import('../src/framework/error/AppError.ts')
const { Errors } = await import('../src/support/Error/Errors.ts')
resolver.deregister()

// Nu b6130c8 tests/support/HttpApiClient.test.ts の全8ケースを移植。
test('送信 body は request schema の parse output', async () => {
  const transport = mock.fn(async () => ({ ok: true }))
  await new HttpApiClient(transport).request('/plans', {
    body: '  title  ', method: HttpMethod.Patch,
    requestSchema: z.string().transform(value => ({ title: value.trim() })),
  })
  assert.equal(transport.mock.callCount(), 1)
  assert.deepEqual(transport.mock.calls[0].arguments, ['/plans', { body: { title: 'title' }, method: HttpMethod.Patch }])
})

test('request contract 違反は送信せず technical Error / original ZodError を保持', async () => {
  const transport = mock.fn(async () => undefined)
  await assert.rejects(new HttpApiClient(transport).request('/plans', {
    body: 'invalid', requestSchema: z.number(),
  }), error => error instanceof ApiRequestSchemaContractError
      && error instanceof ApiError && !(error instanceof AppError) && error.cause instanceof ZodError)
  assert.equal(transport.mock.callCount(), 0)
})

test('response schema の parse output を返す', async () => {
  const client = new HttpApiClient(async () => ({ count: '3' }))
  assert.deepEqual(await client.request('/plans', { responseSchema: z.object({ count: z.coerce.number() }) }), { count: 3 })
})

test('response contract 違反は original ZodError を保持', async () => {
  const client = new HttpApiClient(async () => ({ count: 'invalid' }))
  await assert.rejects(client.request('/plans', { responseSchema: z.object({ count: z.number() }) }),
      error => error instanceof ApiResponseSchemaContractError && error.cause instanceof ZodError)
})

for (const [properties, status] of [[{ statusCode: 404 }, 404], [{ status: 599 }, 599], [{}, undefined]]) {
  test('transport failure status: ' + status, async () => {
    const original = Object.assign(new Error('transport failure'), properties)
    const client = new HttpApiClient(async () => { throw original })
    await assert.rejects(client.request('/plans'), error => error instanceof HttpApiError && error.status === status && error.cause === original)
  })
}

test('schema 未指定時は external value identity を保持', async () => {
  const external = { arbitrary: true }
  assert.equal(await new HttpApiClient(async () => external).request('/plans'), external)
})

test('HttpErrors は statusCode を優先し、非数値と非 Record を無視する', () => {
  assert.equal(HttpErrors.extractStatus({ statusCode: 404, status: 503 }), 404)
  assert.equal(HttpErrors.extractStatus({ statusCode: '404', status: 503 }), 503)
  assert.equal(HttpErrors.extractStatus({ status: '503' }), undefined)
  assert.equal(HttpErrors.extractStatus(null), undefined)
})

test('native fetch は検証後 JSON を一度だけ送信し、非成功 status と trace を保持', async () => {
  const transport = mock.fn(async () => new Response('not JSON', { status: 503, headers: { 'x-trace-id': 'trace-503' } }))
  const client = new HttpApiClient(createFetchTransport(transport))
  await assert.rejects(client.request('/plans', {
    method: HttpMethod.Post, body: '  title ', requestSchema: z.string().trim(),
  }), error => error instanceof HttpApiError && error.status === 503 && Errors.extractTraceId(error) === 'trace-503')
  assert.equal(transport.mock.callCount(), 1)
  assert.deepEqual(transport.mock.calls[0].arguments, ['/plans', {
    method: 'POST', cache: 'no-store', signal: undefined, headers: { 'Content-Type': 'application/json' }, body: '"title"',
  }])
})

test('HTTP 2xx 不正 JSON は SyntaxError と trace を cause chain に保持', async () => {
  const client = new HttpApiClient(createFetchTransport(async () => new Response('bad', { headers: { 'x-trace-id': 'trace-json' } })))
  await assert.rejects(client.request('/plans'), error => error instanceof HttpApiError
      && error.status === 200 && error.cause.cause instanceof SyntaxError && Errors.extractTraceId(error) === 'trace-json')
})

test('optional Signal は transport まで伝播し、中断前後の reason を保持する', async () => {
  const controller = new AbortController()
  const pending = Promise.withResolvers()
  const reason = new Error('cancel')
  const transport = mock.fn((_path, options) => {
    assert.equal(options.signal, controller.signal)
    return pending.promise
  })
  const client = new HttpApiClient(transport)
  const operation = client.request('/plans', { signal: controller.signal })
  controller.abort(reason)
  pending.resolve({ value: 'stale' })
  await assert.rejects(operation, error => error === reason)
  await assert.rejects(client.request('/plans', { signal: controller.signal }), error => error === reason)
  assert.equal(transport.mock.callCount(), 1)
})

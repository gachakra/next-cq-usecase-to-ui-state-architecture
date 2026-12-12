import assert from 'node:assert/strict'
import { test, mock } from 'node:test'
import { z, ZodError } from 'zod'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules()
const { HttpApiClient } = await import('../src/support/Http/HttpApiClient.ts')
const { HttpMethod } = await import('../src/support/Http/HttpMethod.ts')
const { HttpErrors } = await import('../src/support/Http/HttpErrors.ts')
const { createFetchTransport } = await import('../src/support/Http/createFetchTransport.ts')
const { HttpResponseMapping } = await import('../src/support/Http/HttpResponseMapping.ts')
const { ApiResponseMappingError } = await import('../src/support/Http/errors/ApiResponseMappingError.ts')
const { ApiError } = await import('../src/support/Http/errors/ApiError.ts')
const { ApiRequestSchemaContractError } = await import('../src/support/Http/errors/ApiRequestSchemaContractError.ts')
const { ApiResponseSchemaContractError } = await import('../src/support/Http/errors/ApiResponseSchemaContractError.ts')
const { HttpApiError } = await import('../src/support/Http/errors/HttpApiError.ts')
const { AppError } = await import('../src/framework/error/AppError.ts')
const { Errors } = await import('../src/support/Error/Errors.ts')
resolver.deregister()

// Nu b6130c8 tests/support/HttpApiClient.test.ts の全8ケースを移植。
test('送信 body は request schema の parse output', async () => {
  const transport = mock.fn(async () => ({ body: { ok: true }, traceId: undefined }))
  await new HttpApiClient(transport).request('/plans', {
    body: '  title  ', method: HttpMethod.Patch,
    requestSchema: z.string().transform(value => ({ title: value.trim() })),
  })
  assert.equal(transport.mock.callCount(), 1)
  assert.deepEqual(transport.mock.calls[0].arguments, ['/plans', { body: { title: 'title' }, method: HttpMethod.Patch }])
})

test('request contract 違反は送信せず technical Error / original ZodError を保持', async () => {
  const transport = mock.fn(async () => ({ body: undefined, traceId: undefined }))
  await assert.rejects(new HttpApiClient(transport).request('/plans', {
    body: 'invalid', requestSchema: z.number(),
  }), error => error instanceof ApiRequestSchemaContractError
      && error instanceof ApiError && !(error instanceof AppError) && error.cause instanceof ZodError
      && Errors.extractTraceId(error) === undefined)
  assert.equal(transport.mock.callCount(), 0)
})

test('response schema の parse output を返す', async () => {
  const client = new HttpApiClient(async () => ({ body: { count: '3' }, traceId: 'trace-transform' }))
  assert.deepEqual(await client.request('/plans', { responseSchema: z.object({ count: z.coerce.number() }) }), { data: { count: 3 }, meta: { traceId: 'trace-transform' } })
})

test('response contract 違反は original ZodError を保持', async () => {
  const client = new HttpApiClient(async () => ({ body: { count: 'invalid' }, traceId: undefined }))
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
  const result = await new HttpApiClient(async () => ({ body: external, traceId: 'trace-unvalidated' })).request('/plans')
  assert.equal(result.data, external)
  assert.deepEqual(result.meta, { traceId: 'trace-unvalidated' })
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
  pending.resolve({ body: { value: 'stale' }, traceId: 'trace-aborted' })
  await assert.rejects(operation, error => error === reason)
  await assert.rejects(client.request('/plans', { signal: controller.signal }), error => error === reason)
  assert.equal(transport.mock.callCount(), 1)
})


test('Transport の正常 decode は Body と traceId を同じ値に保持し、欠落・空 Header は own undefined とする', async () => {
  const body = { count: '3', traceId: 'body-value' }
  for (const [header, expected] of [[' trace-valid ', 'trace-valid'], [undefined, undefined], [' ', undefined]]) {
    const transport = createFetchTransport(async () => Response.json(body, {
      headers: header === undefined ? {} : { 'x-trace-id': header },
    }))
    const response = await transport('/plans', {})
    assert.deepEqual(response, { body, traceId: expected })
    assert.equal(Object.hasOwn(response, 'traceId'), true)
    const client = new HttpApiClient(transport)
    assert.deepEqual(await client.request('/plans'), { data: body, meta: { traceId: expected } })
    assert.deepEqual(await client.request('/plans', { responseSchema: z.object({ count: z.coerce.number() }) }), {
      data: { count: 3 },
      meta: { traceId: expected },
    })
    await assert.rejects(client.request('/plans', { responseSchema: z.number() }), error =>
        error instanceof ApiResponseSchemaContractError && error.traceId === expected
        && Errors.extractTraceId(error) === expected)
  }
})

test('Response Schema Failure は実 parse の original ZodError identity と応答 trace を維持する', async t => {
  const schema = z.object({ count: z.number() })
  const parse = schema.parse.bind(schema)
  let original
  t.mock.method(schema, 'parse', value => {
    try {
      return parse(value)
    }
    catch (error) {
      original = error
      throw error
    }
  })
  const client = new HttpApiClient(createFetchTransport(async () => Response.json(
      { count: 'invalid' },
      { headers: { 'x-trace-id': 'trace-schema' } },
  )))
  await assert.rejects(client.request('/plans', { responseSchema: schema }), error => {
    assert.ok(error instanceof ApiResponseSchemaContractError)
    assert.ok(original instanceof ZodError)
    assert.equal(error.cause, original)
    assert.deepEqual(Errors.causeChain(error), [error, original])
    assert.equal(error.traceId, 'trace-schema')
    assert.equal(Errors.extractTraceId(error), 'trace-schema')
    assert.equal(Object.hasOwn(original, 'traceId'), false)
    return true
  })
})

test('非 ZodError の Response Schema callback 例外を contract violation に変換しない', async () => {
  const original = new Error('callback failure')
  const client = new HttpApiClient(createFetchTransport(async () => Response.json(
      'value',
      { headers: { 'x-trace-id': 'trace-callback' } },
  )))
  const schema = z.string().transform(() => { throw original })
  await assert.rejects(client.request('/plans', { responseSchema: schema }), error => error === original)
})

test('同一 Client の並行 Request は逆順完了でも各応答の trace を保持する', async () => {
  const pending = new Map([['/a', Promise.withResolvers()], ['/b', Promise.withResolvers()]])
  const client = new HttpApiClient(createFetchTransport(path => pending.get(path).promise))
  const schema = z.number()
  const a = assert.rejects(client.request('/a', { responseSchema: schema }), error =>
      error instanceof ApiResponseSchemaContractError && error.traceId === 'trace-a')
  const b = assert.rejects(client.request('/b', { responseSchema: schema }), error =>
      error instanceof ApiResponseSchemaContractError && error.traceId === 'trace-b')
  pending.get('/b').resolve(Response.json('b', { headers: { 'x-trace-id': 'trace-b' } }))
  await b
  pending.get('/a').resolve(Response.json('a', { headers: { 'x-trace-id': 'trace-a' } }))
  await a
})

test('HTTP 201 後の Schema Failure に trace を保持し、POST を再発行しない', async () => {
  const fetchRequest = mock.fn(async () => Response.json(
      { invalid: true },
      { status: 201, headers: { 'x-trace-id': 'trace-created' } },
  ))
  const client = new HttpApiClient(createFetchTransport(fetchRequest))
  await assert.rejects(client.request('/plans', {
    method: HttpMethod.Post,
    body: { title: 'plan' },
    responseSchema: z.object({ id: z.string() }),
  }), error => error instanceof ApiResponseSchemaContractError && error.traceId === 'trace-created')
  assert.equal(fetchRequest.mock.callCount(), 1)
})


test('並行正常応答は逆順完了でも data と meta を対応付け、別々の mapping failure へ渡す', async () => {
  const pending = new Map([['/a', Promise.withResolvers()], ['/b', Promise.withResolvers()]])
  const client = new HttpApiClient(createFetchTransport(path => pending.get(path).promise))
  const schema = z.string().transform(value => ({ value }))
  const a = client.request('/a', { responseSchema: schema })
  const b = client.request('/b', { responseSchema: schema })
  pending.get('/b').resolve(Response.json('b', { headers: { 'x-trace-id': 'trace-b' } }))
  const responseB = await b
  pending.get('/a').resolve(Response.json('a', { headers: { 'x-trace-id': 'trace-a' } }))
  const responseA = await a
  assert.deepEqual(responseA, { data: { value: 'a' }, meta: { traceId: 'trace-a' } })
  assert.deepEqual(responseB, { data: { value: 'b' }, meta: { traceId: 'trace-b' } })
  for (const response of [responseB, responseA]) {
    const original = new Error(response.data.value)
    assert.throws(() => HttpResponseMapping.apply(response, () => { throw original }), error =>
        error instanceof ApiResponseMappingError && error.cause === original
        && error.traceId === response.meta.traceId)
  }
})

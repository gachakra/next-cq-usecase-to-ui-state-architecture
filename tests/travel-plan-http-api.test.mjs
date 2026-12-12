import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules()
const { TravelPlanHttpApi } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts')
const { HttpApiClient } = await import('../src/support/Http/HttpApiClient.ts')
const { createFetchTransport } = await import('../src/support/Http/createFetchTransport.ts')
const { ApiResponseMappingError } = await import('../src/support/Http/errors/ApiResponseMappingError.ts')
const { UiError } = await import('../src/framework/error/UiError.ts')
const { HttpApiError } = await import('../src/support/Http/errors/HttpApiError.ts')
const { ApiResponseSchemaContractError } = await import('../src/support/Http/errors/ApiResponseSchemaContractError.ts')
resolver.deregister()

function createApi(fetchRequest) {
  return new TravelPlanHttpApi(new HttpApiClient(createFetchTransport(fetchRequest)))
}

const plan = {
  id:         'sample-plan',
  title:      '旅行プラン',
  ready:      true,
  startDate:  '2026-10-11',
  endDate:    '2026-10-14',
  regions:    ['四国'],
  visitNames: ['地中美術館'],
}

test('HTTP 取得は一覧の順序を保持し、通常 API の応答から一覧に必要なデータを取得する', async () => {
  const { signal } = new AbortController()
  const second = { ...plan, id: 'second', ready: false, regions: [], visitNames: [] }
  const httpApi = createApi(async (url, options) => {
    assert.equal(url, '/api/travel-plans')
    assert.deepEqual(options, { cache: 'no-store', method: 'GET', signal })
    return Response.json([{ ...plan, extra: 'ignored' }, second])
  })

  assert.deepEqual(await httpApi.list(signal), [plan, second])
  const emptyHttpApi = createApi(async () => Response.json([]))
  assert.deepEqual(await emptyHttpApi.list(), [])
})

test('HTTP 非成功、解析失敗、不正な応答を一覧として返さない', async () => {
  const unavailable = createApi(async () => new Response('not JSON', { status: 503 }))
  await assert.rejects(unavailable.list(), error => error instanceof HttpApiError && error.status === 503)

  const invalidJson = createApi(async () => new Response('not JSON'))
  await assert.rejects(invalidJson.list(), error => error instanceof HttpApiError && error.cause.cause instanceof SyntaxError)

  const invalidBodies = [
    { plan },
    [null],
    [{ ...plan, ready: 'yes' }],
    [{ ...plan, id: undefined }],
    [{ ...plan, startDate: '2026/10/11' }],
    [{ ...plan, regions: [42] }],
    [{ ...plan, visitNames: null }],
  ]
  for (const body of invalidBodies) {
    const invalidBody = createApi(async () => Response.json(body))
    await assert.rejects(invalidBody.list(), ApiResponseSchemaContractError)
  }
})

test('通信と応答解析の失敗は元の理由を保持する', async () => {
  const networkError = new TypeError('通信失敗')
  const failedFetch = createApi(() => Promise.reject(networkError))
  await assert.rejects(failedFetch.list(), caught => caught instanceof HttpApiError && caught.cause === networkError)

  const readError = { message: '読み取り失敗' }
  const failedRead = createApi(async () => ({ ok: true, status: 200, headers: new Headers(), json: () => Promise.reject(readError) }))
  await assert.rejects(failedRead.list(), caught => caught instanceof HttpApiError && caught.cause.cause === readError)
})

test('取得開始前、レスポンス待機中、本文解析中の中断を尊重する', async () => {
  const pendingResponse = Promise.withResolvers()
  const fetchController = new AbortController()
  const reason = new Error('中断')
  let fetchCalls = 0
  const httpApi = createApi((_url, { signal }) => {
    assert.equal(signal, fetchController.signal)
    fetchCalls += 1
    return pendingResponse.promise
  })

  const pendingFetch = httpApi.list(fetchController.signal)
  fetchController.abort(reason)
  pendingResponse.resolve({ ok: true, json: () => assert.fail('中断済みの本文を読んだ') })
  await assert.rejects(pendingFetch, (caught) => caught === reason)
  await assert.rejects(httpApi.list(fetchController.signal), (caught) => caught === reason)
  assert.equal(fetchCalls, 1)

  const readController = new AbortController()
  const pendingBody = Promise.withResolvers()
  const readingBody = Promise.withResolvers()
  const reading = createApi(async () => ({
    ok: true,
    status: 200,
    headers: new Headers(),
    json() {
      readingBody.resolve()
      return pendingBody.promise
    },
  }))

  const pendingRead = reading.list(readController.signal)
  await readingBody.promise
  readController.abort(reason)
  pendingBody.resolve([plan])
  await assert.rejects(pendingRead, (caught) => caught === reason)
})

test('一覧の必須 nullable 帰着日を内部の own undefined に変換する', async () => {
  const planWithoutReturn = { ...plan, endDate: null }
  const [summary] = await createApi(async () => Response.json([planWithoutReturn])).list()
  assert.equal(Object.hasOwn(summary, 'endDate'), true)
  assert.equal(summary.endDate, undefined)
  await assert.rejects(createApi(async () => Response.json([{ ...plan, endDate: undefined }])).list(), ApiResponseSchemaContractError)
})


test('List の同期 projection failure は technical cause と trace を保持し、UI fallback を変更しない', async () => {
  const original = new TypeError('private projection failure')
  // Client の正常結果を模した test double で projection の throw に限定する。
  const api = new TravelPlanHttpApi({
    async request() {
      return {
        data: { map() { throw original } },
        meta: { traceId: 'trace-list' },
      }
    },
  })
  await assert.rejects(api.list(), error => {
    assert.ok(error instanceof ApiResponseMappingError)
    assert.equal(error.cause, original)
    assert.equal(error.traceId, 'trace-list')
    assert.equal(UiError.from(error).traceId, undefined)
    assert.equal(UiError.from(error).userMessage, '予期しないエラーが発生しました。')
    return true
  })
})

test('List の mapping 前後と失敗時に original abort reason を優先する', async () => {
  for (const timing of ['before', 'after', 'throw']) {
    const controller = new AbortController()
    const reason = { timing }
    let mapped = 0
    const api = new TravelPlanHttpApi({
      async request() {
        if (timing === 'before') {
          controller.abort(reason)
        }
        return {
          data: {
            map() {
              mapped++
              controller.abort(reason)
              if (timing === 'throw') {
                throw new Error('mapping interrupted')
              }
              return []
            },
          },
          meta: { traceId: 'trace-abort' },
        }
      },
    })
    await assert.rejects(api.list(controller.signal), error => error === reason)
    assert.equal(mapped, timing === 'before' ? 0 : 1)
  }
})

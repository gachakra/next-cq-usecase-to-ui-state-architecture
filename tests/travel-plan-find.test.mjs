import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { ZodError } from 'zod'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules({ server: true })
const { GET: list } = await import('../src/app/(endpoints)/api/travel-plans/route.ts')
const { GET: find } = await import('../src/app/(endpoints)/api/travel-plans/[id]/route.ts')
const { POST: create } = await import('../src/app/(endpoints)/api/travel-plans/route.ts')
const { TravelPlanStore, TravelPlanSampleLimits } = await import('../src/server/contexts/TravelPlanner/persistence/TravelPlanStore.ts')
const { TravelPlanHttpApi } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts')
const { TravelPlanRepositoryProvider } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanRepositoryProvider.tsx')
const { useTravelPlanFindUseCase } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanFindUseCase.ts')
const { TravelPlanFindUseCaseError } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanFindUseCaseError.ts')
const { HttpApiClient } = await import('../src/support/Http/HttpApiClient.ts')
const { createFetchTransport } = await import('../src/support/Http/createFetchTransport.ts')
const { ApiResponseMappingError } = await import('../src/support/Http/errors/ApiResponseMappingError.ts')
const { TravelPlanInvariantError, TravelPlanInvariantErrorCode } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError.ts')
const { TravelPlanMapper } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/mappers/TravelPlanMapper.ts')
const { TravelPlanTitle } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle.ts')
const { ApiResponseSchemaContractError } = await import('../src/support/Http/errors/ApiResponseSchemaContractError.ts')
const { TravelPlanRepositoryError } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError.ts')
const { TravelPlanResponseSchema } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/schemas/TravelPlanResponseSchema.ts')
const { Errors } = await import('../src/support/Error/Errors.ts')
const { UiError } = await import('../src/framework/error/UiError.ts')
const { PlanDetailOverview } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanDetailOverview.ts')
resolver.deregister()

const endpoint = 'http://localhost/api/travel-plans'
const id = '019a0000-0000-7000-8000-000000000001'
const missingId = '019a0000-0000-7000-8000-000000000099'
const response = {
  id,
  title: '海と山',
  destination_region_ids: ['okinawa', 'kyushu'],
  start_date: '2026-12-11',
  end_date: null,
  description: '  ',
  highlights: ['海', '山', '海'],
}
const createBody = { ...response, plan_title: response.title }
delete createBody.id
delete createBody.title

function findRequest(value, suffix = '', signal) {
  return find(new Request(endpoint + '/' + encodeURIComponent(value) + suffix, { signal }), {
    params: Promise.resolve({ id: value }),
  })
}

function compose(repository, id) {
  let operation
  function Probe() {
    operation = useTravelPlanFindUseCase(id)
    return null
  }
  renderToString(createElement(TravelPlanRepositoryProvider, { repository }, createElement(Probe)))
  return operation
}

function api(fetchRequest) {
  return new TravelPlanHttpApi(new HttpApiClient(createFetchTransport(fetchRequest)))
}

test('通常 List と Find は同じ canonical ID と基本情報を返す', async () => {
  const summaries = await (await list(new Request(endpoint))).json()
  const repository = api(async (path, options) => {
    const requestedId = path.split('/').at(-1)
    assert.equal(options.method, 'GET')
    assert.equal(options.cache, 'no-store')
    return findRequest(requestedId, '', options.signal)
  })
  const plans = await Promise.all(summaries.map(summary => compose(repository, summary.id).execute()))
  assert.deepEqual(plans.map(plan => plan.id), summaries.map(summary => summary.id))
  for (let i = 0; i < plans.length; i++) {
    assert.equal(plans[i].title, summaries[i].title)
    assert.equal(plans[i].startDate, summaries[i].startDate)
    assert.equal(plans[i].endDate, summaries[i].endDate ?? undefined)
  }
})

test('Create 後の canonical record を Find で読み取り、空白・重複 highlights・未定を保持する', async () => {
  const created = await create(new Request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(createBody),
  }))
  assert.equal(created.status, 201)
  const dto = await created.json()
  const result = await findRequest(dto.id)
  assert.equal(result.status, 200)
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.ok(result.headers.get('x-trace-id'))
  assert.deepEqual(await result.json(), dto)
  const repository = api(async () => findRequest(dto.id))
  const plan = await compose(repository, dto.id).execute()
  assert.equal(plan.description, '  ')
  assert.deepEqual(plan.highlights, response.highlights)
  assert.equal(plan.endDate, undefined)
  assert.equal(PlanDetailOverview.from(plan, '2026-12-10').temporalLabel, '今後')
  assert.equal(PlanDetailOverview.from(plan, '2026-12-11').temporalLabel, '期間中')
  assert.equal(PlanDetailOverview.from(plan, '2027-01-01').endDate, '未定')
  assert.equal(PlanDetailOverview.from(plan, '2027-01-01').destination, '沖縄・九州')
})

test('Find の形式不正・query・対象なし・中断を区別する', async () => {
  assert.equal((await findRequest('sample-naoshima')).status, 400)
  assert.equal((await findRequest(id.toUpperCase())).status, 400)
  assert.equal((await findRequest(id, '?test=error')).status, 400)
  const absent = await findRequest(missingId)
  assert.equal(absent.status, 404)
  assert.equal((await absent.json()).code, 'TRAVEL_PLAN_NOT_FOUND')
  const controller = new AbortController()
  const pending = findRequest(id, '', controller.signal)
  controller.abort()
  assert.equal((await pending).status, 204)
})

test('Find は TTL と defensive copy を List / Create と共有する', () => {
  let now = 100
  const store = new TravelPlanStore(() => now)
  const created = store.create(createBody)
  const found = store.find(created.id)
  found.highlights.push('changed')
  assert.deepEqual(store.find(created.id).highlights, response.highlights)
  now += TravelPlanSampleLimits.LifetimeMs
  assert.equal(store.find(created.id), undefined)
  assert.deepEqual(store.list(), [])
})

test('Find の safe error は NotFound / InvalidData / Unavailable / Unexpected を区別する', async () => {
  const cases = [
    [new Response('private', { status: 404 }), 'TRAVEL_PLAN_NOT_FOUND', '対象の旅行プランが見つかりません。'],
    [new Response('private', { status: 503 }), 'TRAVEL_PLAN_UNAVAILABLE', '現在、旅行プランを読み込めません。少し時間をおいてお試しください。'],
    [new Response('private', { status: 400 }), 'UNEXPECTED', '旅行プランの読み込みに失敗しました。'],
    [new Response('not json'), 'INVALID_TRAVEL_PLAN_DATA', '旅行プランのデータを正しく読み込めませんでした。'],
    [Response.json({ ...response, id: missingId }), 'INVALID_TRAVEL_PLAN_DATA', '旅行プランのデータを正しく読み込めませんでした。'],
    [Response.json({ ...response, end_date: '2026-12-10' }), 'INVALID_TRAVEL_PLAN_DATA', '旅行プランのデータを正しく読み込めませんでした。'],
    [Response.json({ ...response, destination_region_ids: [] }), 'INVALID_TRAVEL_PLAN_DATA', '旅行プランのデータを正しく読み込めませんでした。'],
  ]
  for (const [result, code, message] of cases) {
    await assert.rejects(compose(api(async () => result), id).execute(), error => {
      assert.ok(error instanceof TravelPlanFindUseCaseError)
      assert.equal(error.code, code)
      assert.ok(error.cause?.cause)
      assert.equal(UiError.from(error).userMessage, message)
      return true
    })
  }
})

test('Find は signal と元の abort reason を Repository / UseCase 境界で維持する', async () => {
  const controller = new AbortController()
  const reason = new Error('aborted')
  const read = Promise.withResolvers()
  const operation = compose(api(async (_path, options) => {
    assert.equal(options.signal, controller.signal)
    return read.promise
  }), id)
  const pending = operation.execute({ signal: controller.signal })
  controller.abort(reason)
  read.resolve(Response.json(response))
  await assert.rejects(pending, error => error === reason)
  await assert.rejects(operation.execute({ signal: controller.signal }), error => error === reason)
})

test('Detail projection は予定期間両端と optional empty を正しく表示する', () => {
  const plan = {
    title: '旅',
    destinationRegionIds: ['kyushu', 'okinawa'],
    startDate: '2026-12-11',
    endDate: '2026-12-15',
    description: '',
    highlights: ['重複', '重複'],
  }
  const labels = [
    ['2026-12-10', '今後'],
    ['2026-12-11', '期間中'],
    ['2026-12-15', '期間中'],
    ['2026-12-16', '過去'],
  ]
  for (const [today, label] of labels) {
    const view = PlanDetailOverview.from(plan, today)
    assert.equal(view.temporalLabel, label)
    assert.equal(view.description, undefined)
    assert.equal(view.destination, '九州・沖縄')
    assert.deepEqual(view.highlights, plan.highlights)
  }
  assert.equal(PlanDetailOverview.from({ ...plan, description: ' \n ' }, '2026-12-11').description, ' \n ')
  assert.equal(PlanDetailOverview.from({ ...plan, endDate: plan.startDate }, plan.startDate).temporalLabel, '期間中')
  assert.equal(PlanDetailOverview.from(plan, undefined).temporalLabel, '')
})


/**
 * 不正な外部応答を再現する loopback HTTP server。
 * 製品 API の正常応答生成を変更せず、実 native fetch / Transport / Client /
 * Repository / UseCase の境界を検証する。Server-side 不具合の再現用であり、
 * 製品 handler がこの応答を生成するという主張ではない。
 */
async function responseServer(t, cases) {
  const calls = []
  const server = createServer((request, outgoing) => {
    calls.push(request.url)
    const result = cases.get(request.url)
    if (!result) {
      outgoing.writeHead(404).end()
      return
    }

    outgoing.writeHead(result.status ?? 200, {
      'Content-Type': 'application/json',
      ...(result.traceId === undefined ? {} : { 'x-trace-id': result.traceId }),
    })
    outgoing.end(result.raw ?? JSON.stringify(result.body))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    const closed = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    server.closeAllConnections()
    await closed
  })
  const base = 'http://127.0.0.1:' + server.address().port
  return {
    calls,
    repository: api((path, options) => fetch(new URL(path, base), options)),
  }
}

test('実 HTTP Find の ID 不一致・逆順・不正 DTO は ZodError と同一応答の trace を UiError まで保持する', async t => {
  const thirdId = '019a0000-0000-7000-8000-000000000003'
  const cases = new Map([
    ['/api/travel-plans/' + id, {
      body:    { ...response, id: missingId },
      traceId: 'trace-mismatched-id',
    }],
    ['/api/travel-plans/' + missingId, {
      body:    { ...response, id: missingId, end_date: '2026-12-10' },
      traceId: 'trace-reversed-period',
    }],
    ['/api/travel-plans/' + thirdId, {
      body:    { ...response, id: thirdId, destination_region_ids: [] },
      traceId: 'trace-invalid-dto',
    }],
  ])
  const { calls, repository } = await responseServer(t, cases)
  await Promise.all([id, missingId, thirdId].map(async requestedId => {
    const expected = cases.get('/api/travel-plans/' + requestedId).traceId
    await assert.rejects(compose(repository, requestedId).execute(), error => {
      assert.ok(error instanceof TravelPlanFindUseCaseError)
      assert.equal(error.code, 'INVALID_TRAVEL_PLAN_DATA')
      const chain = Errors.causeChain(error)
      assert.equal(chain.length, 4)
      assert.ok(chain[1] instanceof TravelPlanRepositoryError)
      assert.ok(chain[2] instanceof ApiResponseSchemaContractError)
      assert.ok(chain[3] instanceof ZodError)
      for (const failure of chain.slice(0, 3)) {
        assert.equal(failure.traceId, expected)
      }
      assert.equal(Object.hasOwn(chain[3], 'traceId'), false)
      const ui = UiError.from(error)
      assert.equal(ui.traceId, expected)
      assert.equal(ui.cause, error)
      assert.equal(ui.userMessage, '旅行プランのデータを正しく読み込めませんでした。')
      return true
    })
  }))
  assert.deepEqual(calls.slice().sort(), [...cases.keys()].sort())
})

test('実 HTTP Find の非成功・JSON decode failure は従来どおり trace と安全な文言を保持する', async t => {
  const cases = new Map([
    ['/api/travel-plans/' + id, { status: 503, raw: 'private', traceId: 'trace-503' }],
    ['/api/travel-plans/' + missingId, { raw: 'invalid JSON', traceId: 'trace-json' }],
  ])
  const { repository } = await responseServer(t, cases)
  for (const [requestedId, code, traceId, message] of [
    [id, 'TRAVEL_PLAN_UNAVAILABLE', 'trace-503', '現在、旅行プランを読み込めません。少し時間をおいてお試しください。'],
    [missingId, 'INVALID_TRAVEL_PLAN_DATA', 'trace-json', '旅行プランのデータを正しく読み込めませんでした。'],
  ]) {
    await assert.rejects(compose(repository, requestedId).execute(), error => {
      assert.equal(error.code, code)
      assert.equal(error.traceId, traceId)
      assert.equal(Errors.extractTraceId(error.cause), traceId)
      assert.equal(UiError.from(error).traceId, traceId)
      assert.equal(UiError.from(error).userMessage, message)
      return true
    })
  }
})

test('実 HTTP 200 の空白 title は Domain 再構成 failure の original cause と trace を保持する', async t => {
  const parse = TravelPlanTitle.parse
  let original
  t.mock.method(TravelPlanTitle, 'parse', value => {
    try {
      return parse(value)
    }
    catch (error) {
      original = error
      throw error
    }
  })
  const body = { ...response, title: '   ' }
  assert.equal(TravelPlanResponseSchema.safeParse(body).success, true)
  const { calls, repository } = await responseServer(t, new Map([
    ['/api/travel-plans/' + id, { body, traceId: 'trace-mapper' }],
  ]))
  await assert.rejects(compose(repository, id).execute(), error => {
    assert.ok(error instanceof TravelPlanFindUseCaseError)
    assert.equal(error.code, 'INVALID_TRAVEL_PLAN_DATA')
    assert.ok(error.cause instanceof TravelPlanRepositoryError)
    const mapping = error.cause.cause
    assert.ok(mapping instanceof ApiResponseMappingError)
    assert.ok(original instanceof TravelPlanInvariantError)
    assert.equal(original.code, TravelPlanInvariantErrorCode.InvalidTitleLength)
    assert.equal(mapping.cause, original)
    assert.deepEqual(Errors.causeChain(error), [error, error.cause, mapping, original])
    assert.equal(original.traceId, undefined)
    assert.equal(UiError.from(error).userMessage, '旅行プランのデータを正しく読み込めませんでした。')

    assert.equal(mapping.traceId, 'trace-mapper')
    assert.equal(error.traceId, 'trace-mapper')
    assert.equal(error.cause.traceId, 'trace-mapper')
    assert.equal(UiError.from(error).traceId, 'trace-mapper')
    return true
  })
  assert.deepEqual(calls, ['/api/travel-plans/' + id])
})


test('実 HTTP Find の mapping programming failure は Unexpected とし、Header 欠落も正しく扱う', async t => {
  const original = new RangeError('private mapper failure')
  t.mock.method(TravelPlanMapper, 'toDomain', () => { throw original })
  const cases = new Map([
    ['/api/travel-plans/' + id, { body: response, traceId: 'trace-programming' }],
    ['/api/travel-plans/' + missingId, { body: { ...response, id: missingId } }],
  ])
  const { repository } = await responseServer(t, cases)
  for (const [requestedId, expectedTrace] of [[id, 'trace-programming'], [missingId, undefined]]) {
    await assert.rejects(compose(repository, requestedId).execute(), error => {
      assert.equal(error.code, 'UNEXPECTED')
      const repo = error.cause
      const mapping = repo.cause
      assert.equal(repo.code, 'TRAVEL_PLAN_REPOSITORY_UNEXPECTED')
      assert.ok(mapping instanceof ApiResponseMappingError)
      assert.equal(mapping.cause, original)
      assert.equal(mapping.traceId, expectedTrace)
      assert.equal(error.traceId, expectedTrace)
      assert.equal(UiError.from(error).traceId, expectedTrace)
      assert.equal(UiError.from(error).userMessage, '旅行プランの読み込みに失敗しました。')
      return true
    })
  }
})

test('Find は mapping 前後と mapping throw 時も original abort reason を優先する', async t => {
  const toDomain = TravelPlanMapper.toDomain
  for (const timing of ['before', 'after', 'throw']) {
    const controller = new AbortController()
    const reason = { timing }
    let mapped = 0
    const mock = t.mock.method(TravelPlanMapper, 'toDomain', dto => {
      mapped++
      controller.abort(reason)
      if (timing === 'throw') {
        throw new Error('mapping interrupted')
      }
      return toDomain(dto)
    })
    const repository = new TravelPlanHttpApi({
      async request() {
        if (timing === 'before') {
          controller.abort(reason)
        }
        return { data: response, meta: { traceId: 'trace-abort' } }
      },
    })
    try {
      await assert.rejects(repository.find(id, controller.signal), error => error === reason)
      assert.equal(mapped, timing === 'before' ? 0 : 1)
    }
    finally {
      mock.mock.restore()
    }
  }
})

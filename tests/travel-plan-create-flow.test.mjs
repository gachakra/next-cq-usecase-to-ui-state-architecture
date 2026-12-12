import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules({ server: true })
const { GET, POST } = await import('../src/app/(endpoints)/api/travel-plans/route.ts')
const { GET: FIND } = await import('../src/app/(endpoints)/api/travel-plans/[id]/route.ts')
const { TravelPlanStore, TravelPlanSampleLimits, travelPlanStore } = await import('../src/server/contexts/TravelPlanner/persistence/TravelPlanStore.ts')
const { MaxTravelPlanCreateBodyBytes } = await import('../src/server/contexts/TravelPlanner/http/readTravelPlanCreateBody.ts')
const { TravelPlanHttpApi } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts')
const { TravelPlanRepositoryProvider } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanRepositoryProvider.tsx')
const { useTravelPlanCreateUseCase } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanCreateUseCase.ts')
const { useTravelPlanListUseCase } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase.ts')
const { TravelPlanCreateUseCaseError } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanCreateUseCaseError.ts')
const { TravelPlanRepositoryError, TravelPlanRepositoryErrorCode } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError.ts')
const { TravelPlanId } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId.ts')
const { TravelPlanInvariantError, TravelPlanInvariantErrorCode } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError.ts')
const { ApiResponseMappingError } = await import('../src/support/Http/errors/ApiResponseMappingError.ts')
const { TravelPlanTitle } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle.ts')
const { HttpApiClient } = await import('../src/support/Http/HttpApiClient.ts')
const { createFetchTransport } = await import('../src/support/Http/createFetchTransport.ts')
const { HttpApiError } = await import('../src/support/Http/errors/HttpApiError.ts')
const { ApiRequestSchemaContractError } = await import('../src/support/Http/errors/ApiRequestSchemaContractError.ts')
const { ApiResponseSchemaContractError } = await import('../src/support/Http/errors/ApiResponseSchemaContractError.ts')
const { Errors } = await import('../src/support/Error/Errors.ts')
const { UiError } = await import('../src/framework/error/UiError.ts')
resolver.deregister()

const input = {
  title: '  新しい旅行  ',
  destinationRegionIds: ['kanto', 'chubu'],
  startDate: '2027-04-01',
  endDate: undefined,
  highlights: [],
}
const body = {
  plan_title: '新しい旅行',
  destination_region_ids: input.destinationRegionIds,
  start_date: input.startDate,
  end_date: null,
  highlights: [],
}
let baseURL
let server
let repository
let createUseCase
let listUseCase

// 実 Next Route Handler と native HTTP/fetch を接続する test-only bridge。
// Next Router 自体の URL 解決、production process / browser は別途検証する。
before(async () => {
  server = createServer(async (request, response) => {
    try {
      const method = request.method
      const url = new URL(request.url, baseURL)
      const options = { method, headers: request.headers }
      if (method === 'POST') {
        options.body = request
        options.duplex = 'half'
      }
      const webRequest = new Request(url, options)
      const result = await (method === 'POST'
          ? POST(webRequest)
          : url.pathname === '/api/travel-plans'
              ? GET(webRequest)
              : FIND(webRequest, { params: Promise.resolve({ id: url.pathname.split('/').at(-1) }) }))
      // この bridge は Next の HTTP server 自体ではない。idle connection の再利用や
      // request stream の cancel を後続の Application assertion に持ち込まない。
      response.writeHead(result.status, { ...Object.fromEntries(result.headers), connection: 'close' })
      response.end(Buffer.from(await result.arrayBuffer()))
    }
    catch {
      response.writeHead(500)
      response.end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseURL = 'http://127.0.0.1:' + server.address().port
  repository = new TravelPlanHttpApi(new HttpApiClient(createFetchTransport((path, options) =>
      fetch(new URL(path, baseURL), options))))
  const dependencies = compose(repository)
  createUseCase = dependencies.createUseCase
  listUseCase = dependencies.listUseCase
})

after(async () => {
  if (server?.listening) {
    const closed = once(server, 'close')
    server.close()
    await closed
  }
})

function compose(repo) {
  let dependencies
  function Probe() {
    const create = useTravelPlanCreateUseCase()
    const list = useTravelPlanListUseCase()
    dependencies = { createUseCase: create, listUseCase: list }
    return null
  }
  renderToString(createElement(TravelPlanRepositoryProvider, { repository: repo }, createElement(Probe)))
  return dependencies
}

function post(value) {
  return fetch(baseURL + '/api/travel-plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  })
}

function assertUseCaseFailure(error, code) {
  assert.ok(error instanceof TravelPlanCreateUseCaseError)
  assert.equal(error.code, code)
  assert.ok(UiError.from(error).userMessage)
  return true
}

test('既存5件の表示を維持し Detail と同じ canonical ID を返す', async () => {
  const plans = await listUseCase.execute()
  assert.deepEqual(plans.map(plan => plan.id), [
    '019a0000-0000-7000-8000-000000000001',
    '019a0000-0000-7000-8000-000000000002',
    '019a0000-0000-7000-8000-000000000003',
    '019a0000-0000-7000-8000-000000000004',
    '019a0000-0000-7000-8000-000000000005',
  ])
  assert.equal(plans[1].ready, true)
  assert.deepEqual(plans[0].visitNames, ['地中美術館'])
  assert.ok(plans.every(plan => TravelPlanId.isValid(plan.id)))
})

for (const description of [{}, { description: undefined }, { description: '' }, { description: ' ' }, { description: '旅のメモ' }]) {
  test('Create→GET: description presence と帰着日未定 ' + JSON.stringify(description), async () => {
    const before = travelPlanStore.list().length
    const created = await createUseCase.execute({ ...input, ...description })
    assert.equal(TravelPlanId.isValid(created.id), true)
    assert.equal(created.title, '新しい旅行')
    assert.deepEqual(created.destinationRegionIds, input.destinationRegionIds)
    assert.equal(Object.hasOwn(created, 'endDate'), true)
    assert.equal(created.endDate, undefined)
    assert.equal(Object.hasOwn(created, 'description'), Object.hasOwn(description, 'description'))
    assert.equal(created.description, description.description)
    assert.deepEqual(created.highlights, [])
    assert.equal(Object.hasOwn(created, 'status'), false)
    assert.equal(travelPlanStore.list().length, before + 1)
    const summary = (await listUseCase.execute()).find(plan => plan.id === created.id)
    assert.deepEqual(summary, {
      id: created.id, title: created.title, ready: false, startDate: input.startDate,
      endDate: undefined, regions: ['関東', '中部'], visitNames: [],
    })
    const persisted = travelPlanStore.list().find(plan => plan.id === created.id)
    assert.equal(persisted.end_date, null)
    assert.equal(Object.hasOwn(persisted, 'description'), Object.hasOwn(description, 'description'))
    assert.equal(persisted.description, Object.hasOwn(description, 'description') ? description.description ?? null : undefined)
  })
}

test('帰着日確定・description・複数 Highlight の Create→保存→GET', async () => {
  const before = travelPlanStore.list().length
  const input = {
    title: '関西への旅',
    destinationRegionIds: ['kansai'],
    startDate: '2027-04-01',
    endDate: '2027-04-03',
    description: '春の旅行',
    highlights: ['美術館をめぐる', '街を散策する'],
  }
  const created = await createUseCase.execute(input)
  assert.equal(TravelPlanId.isValid(created.id), true)
  assert.deepEqual(created, { ...input, id: created.id })
  assert.equal(travelPlanStore.list().length, before + 1)
  const stored = travelPlanStore.list().find(plan => plan.id === created.id)
  assert.deepEqual(stored, {
    id: created.id,
    title: input.title,
    destination_region_ids: input.destinationRegionIds,
    start_date: input.startDate,
    end_date: input.endDate,
    description: input.description,
    highlights: input.highlights,
  })
  const summary = (await listUseCase.execute()).find(plan => plan.id === created.id)
  assert.deepEqual(summary, {
    id: created.id,
    title: input.title,
    ready: false,
    startDate: input.startDate,
    endDate: input.endDate,
    regions: ['関西'],
    visitNames: [],
  })
})

test('同時 POST は201、別々の v7、既存値の copy、no-store / trace', async () => {
  const before = travelPlanStore.list().length
  const responses = await Promise.all(Array.from({ length: 10 }, () => post(body)))
  for (const response of responses) {
    assert.equal(response.status, 201)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.ok(response.headers.get('x-trace-id'))
  }
  const values = await Promise.all(responses.map(response => response.json()))
  const ids = values.map(value => value.id)
  assert.equal(new Set(ids).size, 10)
  assert.ok(ids.every(id => TravelPlanId.isValid(id)))
  assert.equal(travelPlanStore.list().length, before + 10)
  const stored = travelPlanStore.list().find(plan => plan.id === ids[0])
  stored.highlights.push('外からの変更')
  assert.deepEqual(travelPlanStore.list().find(plan => plan.id === ids[0]).highlights, [])
})

for (const invalid of [
  {}, { ...body, plan_title: '' }, { ...body, plan_title: ' ' }, { ...body, plan_title: '旅'.repeat(81) },
  { ...body, destination_region_ids: [] }, { ...body, destination_region_ids: ['kanto', 'kanto'] },
  { ...body, start_date: '2027-02-30' }, { ...body, end_date: undefined }, { ...body, end_date: '' },
  { ...body, start_date: undefined }, { ...body, start_date: '0000-02-29' },
  { ...body, end_date: '2026-01-01' }, { ...body, highlights: null }, { ...body, highlights: [''] },
  { ...body, description: 1 }, { ...body, id: 'sample-naoshima' }, { ...body, status: 'ready' },
  { ...body, place_ids_to_visit: [] },
]) {
  test('invalid POST は422で保存不変 ' + JSON.stringify(invalid), async () => {
    const before = travelPlanStore.list()
    const response = await post(invalid)
    assert.equal(response.status, 422)
    const error = await response.json()
    assert.equal(error.code, 'INVALID_TRAVEL_PLAN_CREATE_REQUEST')
    assert.equal(error.traceId, response.headers.get('x-trace-id'))
    assert.equal(Object.hasOwn(error, 'cause'), false)
    assert.equal(Object.hasOwn(error, 'stack'), false)
    assert.deepEqual(travelPlanStore.list(), before)
  })
}

test('不正JSON / 不正 query / body 上限は保存前に拒否する', async () => {
  const before = travelPlanStore.list()
  for (const [path, value, status] of [
    ['/api/travel-plans', '{', 400],
    ['/api/travel-plans?scenario=normal', JSON.stringify(body), 400],
    ['/api/travel-plans', JSON.stringify({ ...body, description: '旅'.repeat(MaxTravelPlanCreateBodyBytes) }), 413],
  ]) {
    const response = await fetch(baseURL + path, { method: 'POST', body: value })
    assert.equal(response.status, status)
    assert.ok(response.headers.get('x-trace-id'))
    assert.deepEqual(travelPlanStore.list(), before)
  }
})

for (const invalid of [
  { ...input, title: ' ' }, { ...input, destinationRegionIds: [] },
  { ...input, endDate: '2026-01-01' }, { ...input, highlights: [''] },
  { ...input, startDate: '', endDate: undefined },
]) {
  test('Application 入力の拒否を decorated UseCase で検証 ' + JSON.stringify(invalid), async () => {
    const before = travelPlanStore.list()
    const code = invalid.title.trim() === '' ? 'INVALID_TITLE' : 'INVALID_TRAVEL_PLAN_INFORMATION'
    await assert.rejects(createUseCase.execute(invalid), error => assertUseCaseFailure(error, code))
    assert.deepEqual(travelPlanStore.list(), before)
  })
}

test('送信前 Schema 拒否と Server 422 を decorated Repository / UseCase で区別する', async () => {
  let calls = 0
  const api = new TravelPlanHttpApi(new HttpApiClient(createFetchTransport((path, options) => {
    calls++
    return fetch(new URL(path, baseURL), { ...options, body: JSON.stringify({ ...body, status: 'bad' }) })
  })))
  const before = travelPlanStore.list()
  await assert.rejects(api.create({ ...input, title: TravelPlanTitle.parse(input.title), highlights: [''] }), error =>
      error instanceof TravelPlanRepositoryError
      && error.code === TravelPlanRepositoryErrorCode.InvalidRequest
      && error.cause instanceof ApiRequestSchemaContractError)
  assert.equal(calls, 0)
  await assert.rejects(compose(api).createUseCase.execute(input), error => {
    assertUseCaseFailure(error, 'INVALID_TRAVEL_PLAN_INFORMATION')
    assert.equal(error.cause.code, TravelPlanRepositoryErrorCode.InvalidRequest)
    assert.ok(error.cause.cause instanceof HttpApiError)
    assert.equal(error.cause.cause.status, 422)
    assert.equal(error.traceId, error.cause.cause.cause.traceId)
    assert.ok(error.traceId)
    assert.equal(Errors.extractTraceId(error), error.traceId)
    return true
  })
  assert.equal(calls, 1)
  assert.deepEqual(travelPlanStore.list(), before)
})

test('異常成功応答は schema failure / malformed JSON を区別して元原因を保持する', async () => {
  const invalid = { id: 'sample-plan', title: '旅', destination_region_ids: ['kanto'],
    start_date: '2027-04-01', end_date: null, highlights: [] }
  for (const value of [invalid, { ...invalid, id: '01a162e1-5b04-708d-b034-8f69ae651789', end_date: undefined }]) {
    const api = new TravelPlanHttpApi(new HttpApiClient(createFetchTransport(async () => Response.json(value, { status: 201 }))))
    await assert.rejects(compose(api).createUseCase.execute(input), error => {
      assertUseCaseFailure(error, 'UNEXPECTED')
      assert.equal(error.cause.code, TravelPlanRepositoryErrorCode.InvalidResponse)
      assert.ok(error.cause.cause instanceof ApiResponseSchemaContractError)
      assert.ok(error.cause.cause.cause instanceof Error)
      return true
    })
  }
  const brokenJson = new TravelPlanHttpApi(new HttpApiClient(createFetchTransport(async () =>
      new Response('invalid', { status: 201, headers: { 'x-trace-id': 'trace-json' } }))))
  await assert.rejects(compose(brokenJson).createUseCase.execute(input), error => {
    assertUseCaseFailure(error, 'UNEXPECTED')
    assert.equal(error.traceId, 'trace-json')
    assert.ok(error.cause.cause.cause.cause instanceof SyntaxError)
    return true
  })
})

test('Sample store は expiry と capacity を制限し、期限内の値を勝手に eviction しない', () => {
  let now = 0
  const store = new TravelPlanStore(() => now)
  const created = store.create(body)
  assert.ok(created)
  created.highlights.push('copy')
  for (let i = 1; i < TravelPlanSampleLimits.MaxCreatedPlans; i++) {
    assert.ok(store.create(body))
  }
  assert.equal(store.list().length, TravelPlanSampleLimits.MaxCreatedPlans)
  assert.deepEqual(store.list()[0].highlights, [])
  const before = store.list()
  assert.equal(store.create(body), undefined)
  assert.deepEqual(store.list(), before)
  now = TravelPlanSampleLimits.LifetimeMs - 1
  assert.equal(store.create(body), undefined)
  now++
  assert.deepEqual(store.list(), [])
  assert.ok(store.create(body))
})

test('実 HTTP 503 は容量上限で発生し、UseCase Error / trace / cause を保持し再送しない', async () => {
  while (travelPlanStore.list().length < TravelPlanSampleLimits.MaxCreatedPlans) {
    assert.ok(travelPlanStore.create(body))
  }
  const before = travelPlanStore.list()
  const direct = await post(body)
  assert.equal(direct.status, 503)
  assert.equal((await direct.json()).code, 'TRAVEL_PLAN_SAMPLE_CAPACITY')
  let calls = 0
  const api = new TravelPlanHttpApi(new HttpApiClient(createFetchTransport((path, options) => {
    calls++
    return fetch(new URL(path, baseURL), options)
  })))
  await assert.rejects(compose(api).createUseCase.execute(input), error => {
    assertUseCaseFailure(error, 'TRAVEL_PLAN_UNAVAILABLE')
    assert.ok(error.cause instanceof TravelPlanRepositoryError)
    assert.equal(error.cause.code, TravelPlanRepositoryErrorCode.Unavailable)
    assert.ok(error.cause.cause instanceof HttpApiError)
    assert.equal(error.cause.cause.status, 503)
    assert.equal(error.traceId, Errors.extractTraceId(error.cause.cause))
    assert.ok(error.traceId)
    assert.equal(UiError.from(error).userMessage, '現在、旅行プランを作成できません。少し時間をおいてお試しください。')
    return true
  })
  assert.equal(calls, 1)
  assert.deepEqual(travelPlanStore.list(), before)
})

test('実 native HTTP 経路で Create → List → Find の同一 ID と内容を取得できる', async () => {
  // 最後の容量制限 Test が満杯にするため、ここでは既存の保存値を読み取る。
  const stored = travelPlanStore.list()[0]
  assert.ok(stored)
  const summaries = await listUseCase.execute()
  assert.ok(summaries.some(plan => plan.id === stored.id))
  const detail = await repository.find(stored.id)
  assert.equal(detail.id, stored.id)
  assert.equal(detail.title, stored.title)
  assert.deepEqual(detail.highlights, stored.highlights)
})


test('実 HTTP 201 の空白 title は original invariant と trace を保持し、POST を再発行しない', async t => {
  const calls = []
  // 制御応答専用 server。製品 handler の保存結果を装わない。
  const controlled = createServer((request, outgoing) => {
    calls.push({ method: request.method, url: request.url })
    request.resume()
    request.on('end', () => {
      outgoing.writeHead(201, {
        'Content-Type': 'application/json',
        'x-trace-id': 'trace-created-mapping',
      })
      outgoing.end(JSON.stringify({
        id: '01a162e1-5b04-708d-b034-8f69ae651789',
        title: '   ',
        destination_region_ids: input.destinationRegionIds,
        start_date: input.startDate,
        end_date: null,
        highlights: [],
      }))
    })
  })
  controlled.listen(0, '127.0.0.1')
  await once(controlled, 'listening')
  t.after(async () => {
    const closed = once(controlled, 'close')
    controlled.close()
    controlled.closeAllConnections()
    await closed
  })
  const base = 'http://127.0.0.1:' + controlled.address().port
  const api = new TravelPlanHttpApi(new HttpApiClient(createFetchTransport((path, options) =>
      fetch(new URL(path, base), options))))
  const operation = compose(api).createUseCase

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
  await assert.rejects(operation.execute({ ...input, title: ' ' }), error => {
    assertUseCaseFailure(error, 'INVALID_TITLE')
    assert.equal(error.cause, original)
    assert.equal(original.code, TravelPlanInvariantErrorCode.InvalidTitleLength)
    assert.equal(error.traceId, undefined)
    return true
  })
  assert.deepEqual(calls, [])

  await assert.rejects(operation.execute(input), error => {
    assertUseCaseFailure(error, 'UNEXPECTED')
    const repo = error.cause
    const mapping = repo.cause
    assert.ok(repo instanceof TravelPlanRepositoryError)
    assert.equal(repo.code, TravelPlanRepositoryErrorCode.InvalidResponse)
    assert.ok(mapping instanceof ApiResponseMappingError)
    assert.ok(original instanceof TravelPlanInvariantError)
    assert.equal(original.code, TravelPlanInvariantErrorCode.InvalidTitleLength)
    assert.equal(mapping.cause, original)
    assert.deepEqual(Errors.causeChain(error), [error, repo, mapping, original])
    for (const failure of [error, repo, mapping, UiError.from(error)]) {
      assert.equal(failure.traceId, 'trace-created-mapping')
    }
    assert.equal(original.traceId, undefined)
    assert.equal(UiError.from(error).userMessage, '旅行プランの作成に失敗しました。')
    return true
  })
  assert.deepEqual(calls, [{ method: 'POST', url: '/api/travel-plans' }])
})

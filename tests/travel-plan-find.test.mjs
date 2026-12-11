import assert from 'node:assert/strict'
import { test } from 'node:test'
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

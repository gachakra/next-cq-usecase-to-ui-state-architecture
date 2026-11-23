import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TravelPlanHttpRepository } from '../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpRepository.ts'

const plan = {
  id:         'sample-plan',
  title:      '旅行プラン',
  ready:      true,
  startDate:  '2026-10-11',
  endDate:    '2026-10-14',
  regions:    ['四国'],
  visitNames: ['地中美術館'],
}

test('HTTP 取得は一覧の順序を保持し、開発用応答から一覧に必要なデータを取得する', async () => {
  const { signal } = new AbortController()
  const second = { ...plan, id: 'second', ready: false, regions: [], visitNames: [] }
  const repository = new TravelPlanHttpRepository(async (url, options) => {
    assert.equal(url, '/api/travel-plans')
    assert.deepEqual(options, { cache: 'no-store', signal })
    return Response.json([{ ...plan, extra: 'ignored' }, second])
  })

  assert.deepEqual(await repository.list(signal), [plan, second])
  const emptyRepository = new TravelPlanHttpRepository(async () => Response.json([]))
  assert.deepEqual(await emptyRepository.list(), [])
})

test('HTTP 非成功、解析失敗、不正な応答を一覧として返さない', async () => {
  const unavailable = new TravelPlanHttpRepository(async () => new Response('not JSON', { status: 503 }))
  await assert.rejects(unavailable.list(), /HTTP 503/)

  const invalidJson = new TravelPlanHttpRepository(async () => new Response('not JSON'))
  await assert.rejects(invalidJson.list(), SyntaxError)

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
    const invalidBody = new TravelPlanHttpRepository(async () => Response.json(body))
    await assert.rejects(invalidBody.list(), /Invalid travel plan list response/)
  }
})

test('通信と応答解析の失敗は元の理由を保持する', async () => {
  const networkError = new TypeError('通信失敗')
  const failedFetch = new TravelPlanHttpRepository(() => Promise.reject(networkError))
  await assert.rejects(failedFetch.list(), (caught) => caught === networkError)

  const readError = { message: '読み取り失敗' }
  const failedRead = new TravelPlanHttpRepository(async () => ({ ok: true, json: () => Promise.reject(readError) }))
  await assert.rejects(failedRead.list(), (caught) => caught === readError)
})

test('取得開始前、レスポンス待機中、本文解析中の中断を尊重する', async () => {
  const pendingResponse = Promise.withResolvers()
  const fetchController = new AbortController()
  const reason = new Error('中断')
  let fetchCalls = 0
  const repository = new TravelPlanHttpRepository((_url, { signal }) => {
    assert.equal(signal, fetchController.signal)
    fetchCalls += 1
    return pendingResponse.promise
  })

  const pendingFetch = repository.list(fetchController.signal)
  fetchController.abort(reason)
  pendingResponse.resolve({ ok: true, json: () => assert.fail('中断済みの本文を読んだ') })
  await assert.rejects(pendingFetch, (caught) => caught === reason)
  await assert.rejects(repository.list(fetchController.signal), (caught) => caught === reason)
  assert.equal(fetchCalls, 1)

  const readController = new AbortController()
  const pendingBody = Promise.withResolvers()
  const readingBody = Promise.withResolvers()
  const reading = new TravelPlanHttpRepository(async () => ({
    ok: true,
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

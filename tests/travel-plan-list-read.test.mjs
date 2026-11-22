import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPlanListPreviewReader } from '../src/features/travel-plans/createPlanListPreviewReader.ts'
import { travelPlanListRead } from '../src/features/travel-plans/travelPlanListRead.ts'

test('一覧取得は同じSignalを取得元に渡し、取得順と結果を保持する', async () => {
  const plans = Object.freeze([{ id: 'second' }, { id: 'first' }])
  const { signal } = new AbortController()
  const readPlans = async (receivedSignal) => {
    assert.equal(receivedSignal, signal)
    return plans
  }

  assert.equal(await travelPlanListRead(readPlans, signal), plans)
})

test('一覧取得は取得元の同期的な例外とPromiseの拒否を伝える', async () => {
  const { signal } = new AbortController()
  const error = new Error('取得失敗')
  const throwError = () => {
    throw error
  }

  await assert.rejects(travelPlanListRead(throwError, signal), (caught) => caught === error)
  await assert.rejects(travelPlanListRead(() => Promise.reject(error), signal), (caught) => caught === error)
})

test('一覧取得は開始前の中断を尊重し、取得元が中断を無視しても結果を返さない', async () => {
  const controller = new AbortController()
  const read = Promise.withResolvers()
  const reason = new Error('中断')
  const inFlight = travelPlanListRead(() => read.promise, controller.signal)

  controller.abort(reason)
  read.resolve([])

  await assert.rejects(inFlight, (caught) => caught === reason)
  await assert.rejects(
      travelPlanListRead(() => assert.fail('取得元を呼び出さない'), controller.signal),
      (caught) => caught === reason,
  )
})

test('Previewは通信条件を維持し、HTTP成功と失敗で試行回数を進める', async () => {
  const { signal } = new AbortController()
  const urls = []
  const statusCodes = [200, 503, 503, 200]
  const readPlans = createPlanListPreviewReader('refresh-error', async (url, options) => {
    urls.push(url)
    assert.deepEqual(options, { cache: 'no-store', signal })
    return Response.json([], { status: statusCodes.shift() })
  })

  assert.deepEqual(await readPlans(signal), [])
  await assert.rejects(readPlans(signal), /HTTP 503/)
  await assert.rejects(readPlans(signal), /HTTP 503/)
  assert.deepEqual(await readPlans(signal), [])
  assert.deepEqual(urls, [
    '/api/dev/travel-plans?scenario=refresh-error&attempt=1',
    '/api/dev/travel-plans?scenario=refresh-error&attempt=2',
    '/api/dev/travel-plans?scenario=refresh-error&attempt=3',
    '/api/dev/travel-plans?scenario=refresh-error&attempt=4',
  ])
})

test('Previewは中断・通信失敗・JSON解析失敗を試行に数えない', async () => {
  const controller = new AbortController()
  const body = Promise.withResolvers()
  const readBody = Promise.withResolvers()
  const urls = []
  const readPlans = createPlanListPreviewReader('error', async (url) => {
    urls.push(url)
    switch (urls.length) {
      case 1:
        return {
          ok: true,
          json: () => {
            readBody.resolve()
            return body.promise
          },
        }
      case 2:
        throw new Error('通信失敗')
      case 3:
        return new Response('invalid JSON')
      default:
        return Response.json([])
    }
  })

  const inFlight = readPlans(controller.signal)
  await readBody.promise
  controller.abort()
  body.resolve([])
  await assert.rejects(inFlight, { name: 'AbortError' })
  await assert.rejects(readPlans(controller.signal), { name: 'AbortError' })
  const { signal } = new AbortController()
  await assert.rejects(readPlans(signal), /通信失敗/)
  await assert.rejects(readPlans(signal), SyntaxError)
  assert.deepEqual(await readPlans(signal), [])

  assert.deepEqual(urls, Array(4).fill('/api/dev/travel-plans?scenario=error&attempt=1'))
})

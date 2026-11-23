import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TravelPlanFakeDataSource } from '../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/testing/TravelPlanFakeDataSource.ts'

const sampleIds = ['sample-naoshima', 'sample-kyoto', 'sample-hokkaido', 'sample-kanazawa', 'sample-okinawa']

test('Fake は Case ごとの応答順を保ち、最後の応答を繰り返す', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })

  function list(fakeDataSource) {
    const plans = fakeDataSource.list()
    t.mock.timers.tick(900)
    return plans
  }

  const empty = new TravelPlanFakeDataSource('empty')
  assert.deepEqual(await list(empty), [])
  assert.deepEqual(await list(empty), [])

  const initialError = new TravelPlanFakeDataSource('initial-error')
  await assert.rejects(list(initialError), /Test travel plan list unavailable/)
  assert.deepEqual((await list(initialError)).map(({ id }) => id), sampleIds)

  const refreshError = new TravelPlanFakeDataSource('refresh-error')
  assert.deepEqual((await list(refreshError)).map(({ id }) => id), sampleIds)
  let failure
  await assert.rejects(list(refreshError), (error) => {
    failure = error
    return error instanceof Error
  })
  await assert.rejects(list(refreshError), (error) => error === failure)
  assert.deepEqual((await list(refreshError)).map(({ id }) => id), sampleIds)
  assert.deepEqual((await list(refreshError)).map(({ id }) => id), sampleIds)
})

test('開始前・待機中・タイマー完了直後の中断は応答順を進めない', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const fakeDataSource = new TravelPlanFakeDataSource('initial-error')
  const aborted = AbortSignal.abort(new Error('開始前の中断'))
  await assert.rejects(fakeDataSource.list(aborted), (error) => error === aborted.reason)

  const waiting = new AbortController()
  const waitingPlans = fakeDataSource.list(waiting.signal)
  waiting.abort(new Error('待機中の中断'))
  await assert.rejects(waitingPlans, (error) => error === waiting.signal.reason)

  const elapsed = new AbortController()
  const elapsedPlans = fakeDataSource.list(elapsed.signal)
  t.mock.timers.tick(900)
  elapsed.abort(new Error('タイマー完了直後の中断'))
  await assert.rejects(elapsedPlans, (error) => error === elapsed.signal.reason)

  const initial = fakeDataSource.list()
  t.mock.timers.tick(900)
  await assert.rejects(initial, /Test travel plan list unavailable/)

  const retry = fakeDataSource.list()
  t.mock.timers.tick(900)
  assert.deepEqual((await retry).map(({ id }) => id), sampleIds)
})

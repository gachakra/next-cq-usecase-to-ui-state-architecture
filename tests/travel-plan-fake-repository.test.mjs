import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TravelPlanFakeRepository } from '../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/testing/TravelPlanFakeRepository.ts'

const sampleIds = ['sample-naoshima', 'sample-kyoto', 'sample-hokkaido', 'sample-kanazawa', 'sample-okinawa']

test('Fake は Case ごとの応答順を保ち、最後の応答を繰り返す', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })

  function list(repository) {
    const plans = repository.list()
    t.mock.timers.tick(900)
    return plans
  }

  const empty = new TravelPlanFakeRepository('empty')
  assert.deepEqual(await list(empty), [])
  assert.deepEqual(await list(empty), [])

  const initialError = new TravelPlanFakeRepository('initial-error')
  await assert.rejects(list(initialError), /Test travel plan list unavailable/)
  assert.deepEqual((await list(initialError)).map(({ id }) => id), sampleIds)

  const refreshError = new TravelPlanFakeRepository('refresh-error')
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
  const repository = new TravelPlanFakeRepository('initial-error')
  const aborted = AbortSignal.abort(new Error('開始前の中断'))
  await assert.rejects(repository.list(aborted), (error) => error === aborted.reason)

  const waiting = new AbortController()
  const waitingPlans = repository.list(waiting.signal)
  waiting.abort(new Error('待機中の中断'))
  await assert.rejects(waitingPlans, (error) => error === waiting.signal.reason)

  const elapsed = new AbortController()
  const elapsedPlans = repository.list(elapsed.signal)
  t.mock.timers.tick(900)
  elapsed.abort(new Error('タイマー完了直後の中断'))
  await assert.rejects(elapsedPlans, (error) => error === elapsed.signal.reason)

  const initial = repository.list()
  t.mock.timers.tick(900)
  await assert.rejects(initial, /Test travel plan list unavailable/)

  const retry = repository.list()
  t.mock.timers.tick(900)
  assert.deepEqual((await retry).map(({ id }) => id), sampleIds)
})

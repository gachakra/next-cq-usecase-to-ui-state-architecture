import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createTravelPlanListRequest, startTravelPlanListRefresh } from '../src/features/travel-plans/createTravelPlanListRequest.ts'

const query = (readPlans) => ({ execute: ({ signal }) => readPlans(signal) })

test('初回取得、旧データを保持した更新、失敗、再取得成功の順に遷移する', async () => {
  const request = createTravelPlanListRequest()
  const initialPlans = [{ id: 'first' }]
  const recoveredPlans = [{ id: 'recovered' }]
  const error = new Error('更新失敗')
  let state = { kind: 'loading' }
  const observe = (completion) => {
    state = completion
  }

  assert.equal(request.start(query(async () => initialPlans), observe), true)
  assert.deepEqual(state, { kind: 'loading' })
  await setImmediate()
  assert.equal(state.kind, 'loaded')
  assert.equal(state.plans, initialPlans)
  assert.equal(typeof state.completedAt, 'number')

  const refresh = Promise.withResolvers()
  assert.equal(request.start(query(() => refresh.promise), observe), true)
  state = startTravelPlanListRefresh(state)
  assert.equal(state.kind, 'refreshing')
  assert.equal(state.plans, initialPlans)

  refresh.reject(error)
  await setImmediate()
  assert.deepEqual(state, { kind: 'failed', error })

  assert.equal(request.start(query(async () => recoveredPlans), observe), true)
  state = startTravelPlanListRefresh(state)
  assert.deepEqual(state, { kind: 'refreshing', plans: [] })
  await setImmediate()
  assert.equal(state.kind, 'loaded')
  assert.equal(state.plans, recoveredPlans)
})

test('取得開始直後と通信中の両方で重複開始を拒否し、同期例外の後は再試行できる', async () => {
  const request = createTravelPlanListRequest()
  const read = Promise.withResolvers()
  const completions = []
  const observe = (completion) => completions.push(completion)
  const rejectDuplicate = () => assert.fail('重複リクエストは取得元を呼び出さない')

  assert.equal(request.start(query(() => read.promise), observe), true)
  assert.equal(request.start(query(rejectDuplicate), observe), false)
  await setImmediate()
  assert.equal(request.start(query(rejectDuplicate), observe), false)

  read.resolve([])
  await setImmediate()
  assert.equal(completions.length, 1)
  assert.equal(completions[0].kind, 'loaded')

  const error = new Error('同期例外')
  const throwError = () => {
    throw error
  }
  assert.equal(request.start(query(throwError), observe), true)
  await setImmediate()
  assert.deepEqual(completions[1], { kind: 'failed', error })

  assert.equal(request.start(query(throwError), observe), true)
  await setImmediate()
  assert.deepEqual(completions[2], { kind: 'failed', error })
  assert.notEqual(completions[1], completions[2])
})

test('Strict Modeのセットアップ・クリーンアップ・再セットアップで通信は一度だけ始まる', async () => {
  const request = createTravelPlanListRequest()
  const completions = []
  const signals = []
  const readPlans = async (signal) => {
    signals.push(signal)
    return []
  }
  const observe = (completion) => completions.push(completion)

  assert.equal(request.start(query(readPlans), observe), true)
  request.abort()
  assert.equal(request.start(query(readPlans), observe), true)
  await setImmediate()

  assert.equal(signals.length, 1)
  assert.equal(signals[0].aborted, false)
  assert.equal(completions.length, 1)
  assert.equal(completions[0].kind, 'loaded')
})

test('中断後の古い成功・失敗は通知せず、新しいリクエストを解放しない', async (t) => {
  for (const outcome of ['resolve', 'reject']) {
    await t.test(outcome, async () => {
      const request = createTravelPlanListRequest()
      const oldRead = Promise.withResolvers()
      const oldSignal = Promise.withResolvers()
      const currentRead = Promise.withResolvers()
      const completions = []
      const observe = (completion) => completions.push(completion)

      request.start(query((signal) => {
        oldSignal.resolve(signal)
        return oldRead.promise
      }), observe)
      const signal = await oldSignal.promise
      request.abort()
      assert.equal(signal.aborted, true)
      assert.equal(request.start(query(() => currentRead.promise), observe), true)

      oldRead[outcome](outcome === 'resolve' ? [{ id: 'stale' }] : new Error('古い失敗'))
      await setImmediate()
      assert.deepEqual(completions, [])
      assert.equal(request.start(query(() => assert.fail('新しい取得は実行中')), observe), false)

      const plans = [{ id: 'current' }]
      currentRead.resolve(plans)
      await setImmediate()
      assert.equal(completions.length, 1)
      assert.equal(completions[0].kind, 'loaded')
      assert.equal(completions[0].plans, plans)
    })
  }
})

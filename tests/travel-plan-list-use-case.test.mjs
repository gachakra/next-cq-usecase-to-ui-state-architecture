import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TravelPlanListUseCase } from '../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/TravelPlanListUseCase.ts'

test('UseCase は一覧の取得結果と順序を保持し、指定された Signal を Repository に渡す', async () => {
  const plans = Object.freeze([{ id: 'second' }, { id: 'first' }])
  const { signal } = new AbortController()
  const signals = []
  const repository = {
    async list(receivedSignal) {
      signals.push(receivedSignal)
      return plans
    },
  }
  const useCase = new TravelPlanListUseCase(repository)

  assert.equal(await useCase.execute(), plans)
  assert.equal(await useCase.execute({ signal }), plans)
  assert.equal(await useCase.execute({}), plans)
  assert.deepEqual(signals, [undefined, signal, undefined])
})

test('UseCase は実行前と取得完了前の中断を尊重し、Repository が中断を無視してもデータを返さない', async () => {
  const controller = new AbortController()
  const readPlans = Promise.withResolvers()
  const reason = new Error('中断')
  let calls = 0
  const repository = {
    list() {
      calls += 1
      return readPlans.promise
    },
  }
  const useCase = new TravelPlanListUseCase(repository)
  const invocation = { signal: controller.signal }
  const inFlight = useCase.execute(invocation)

  controller.abort(reason)
  readPlans.resolve([])

  await assert.rejects(inFlight, (caught) => caught === reason)
  await assert.rejects(useCase.execute(invocation), (caught) => caught === reason)
  assert.equal(calls, 1)
})

test('UseCase は Repository の同期例外および Promise の拒否をそのまま返す', async () => {
  const error = new Error('取得失敗')
  const rejectedRead = new TravelPlanListUseCase({ list: () => Promise.reject(error) })
  const throwingRead = new TravelPlanListUseCase({
    list() {
      throw error
    },
  })

  await assert.rejects(rejectedRead.execute(), (caught) => caught === error)
  await assert.rejects(throwingRead.execute(), (caught) => caught === error)
})

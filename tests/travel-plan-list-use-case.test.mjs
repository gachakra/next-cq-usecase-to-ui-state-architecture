import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useLayoutEffect } from 'react'
import ts from 'typescript'
import { TravelPlanFakeDataSource } from '../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/testing/TravelPlanFakeDataSource.ts'
import { useQueryExecution } from '../src/framework/cq-execution/query/useQueryExecution.ts'

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

const travelPlanRoot = new URL('../src/contexts/TravelPlanner/kernel/TravelPlan/', import.meta.url)

// Next で解決される相対 import と Provider の TSX を Node のテストで読み込む。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(travelPlanRoot.href) && specifier.startsWith('.')) {
      const target = ['.ts', '.tsx']
          .map((extension) => new URL(`${specifier}${extension}`, context.parentURL))
          .find((candidate) => existsSync(candidate))
      if (target) {
        return nextResolve(target.href, context)
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith(travelPlanRoot.href) && url.endsWith('.tsx')) {
      const source = readFileSync(new URL(url), 'utf8')
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
      })
      return { format: 'module', source: outputText, shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

const useCaseModule = await import(new URL('usecases/useTravelPlanListUseCase.ts', travelPlanRoot))
const { useTravelPlanListUseCase } = useCaseModule
const { TravelPlanRepositoryProvider, useTravelPlanRepository } = await import(
    new URL('providers/TravelPlanRepositoryProvider.tsx', travelPlanRoot))
const { TravelPlanHttpApiProvider } = await import(new URL('providers/TravelPlanHttpApiProvider.tsx', travelPlanRoot))
const { TravelPlanFakeDataSourceProvider } = await import(
    new URL('providers/testing/TravelPlanFakeDataSourceProvider.tsx', travelPlanRoot))
resolver.deregister()

test('公開 Hook が注入された取得元を使い、一覧データの参照と順序を保持する', async (t) => {
  assert.deepEqual(Object.keys(useCaseModule), ['useTravelPlanListUseCase'])
  const plans = Object.freeze([{ id: 'second' }, { id: 'first' }])
  const { signal } = new AbortController()
  const signals = []
  const repository = {
    async list(receivedSignal) {
      signals.push(receivedSignal)
      return plans
    },
  }
  const screen = mountTravelPlan(t, UseCaseProbe)
  await screen.render(TravelPlanRepositoryProvider, { repository })
  const { useCase } = screen.current

  assert.equal(await useCase.execute(), plans)
  assert.equal(await useCase.execute({ signal }), plans)
  assert.equal(await useCase.execute({}), plans)
  assert.deepEqual(signals, [undefined, signal, undefined])
})

test('UseCase は実行前と取得完了前の中断を尊重し、Repository が中断を無視してもデータを返さない', async (t) => {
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
  const screen = mountTravelPlan(t, UseCaseProbe)
  await screen.render(TravelPlanRepositoryProvider, { repository })
  const { useCase } = screen.current
  const invocation = { signal: controller.signal }
  const inFlight = useCase.execute(invocation)

  controller.abort(reason)
  readPlans.resolve([])

  await assert.rejects(inFlight, (caught) => caught === reason)
  await assert.rejects(useCase.execute(invocation), (caught) => caught === reason)
  assert.equal(calls, 1)
})

test('UseCase は Repository の同期例外と Promise の拒否理由をそのまま返す', async (t) => {
  const error = new Error('取得失敗')
  const reason = { kind: 'non-error' }
  const throwingRepository = { list() { throw error } }
  const rejectingRepository = { list: () => Promise.reject(reason) }
  const screen = mountTravelPlan(t, UseCaseProbe)

  await screen.render(TravelPlanRepositoryProvider, { key: 'throw', repository: throwingRepository })
  await assert.rejects(screen.current.useCase.execute(), (caught) => caught === error)

  await screen.render(TravelPlanRepositoryProvider, { key: 'reject', repository: rejectingRepository })
  await assert.rejects(screen.current.useCase.execute(), (caught) => caught === reason)
})

test('HTTP Provider の取得元と UseCase は Strict Mode で再描画・更新をまたぎ、ページのマウントごとに独立する', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url)
    return Response.json([])
  })

  const screen = mountTravelPlan(t, QueryProbe)
  await screen.render(TravelPlanHttpApiProvider, { key: 'first' })
  const { useCase, repository } = screen.current
  assert.equal(screen.current.execution.isSuccess, true)
  assert.equal(urls.length, 1)

  await screen.render(TravelPlanHttpApiProvider, { key: 'first' })
  assert.equal(screen.current.useCase, useCase)
  assert.equal(screen.current.repository, repository)
  assert.equal(urls.length, 1)

  await act(async () => assert.equal(screen.current.execution.refresh(), true))
  assert.equal(screen.current.useCase, useCase)
  assert.equal(screen.current.repository, repository)
  assert.equal(screen.current.execution.isSuccess, true)
  assert.equal(urls.length, 2)

  await screen.render(TravelPlanHttpApiProvider, { key: 'next' })
  assert.notEqual(screen.current.useCase, useCase)
  assert.notEqual(screen.current.repository, repository)
  assert.deepEqual(urls, Array(3).fill('/api/travel-plans'))
})

test('Case で Provider を切り替えると旧取得を中断し、新しい取得元と表示状態を開始する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const signals = []
  const list = TravelPlanFakeDataSource.prototype.list
  t.mock.method(TravelPlanFakeDataSource.prototype, 'list', function (signal) {
    signals.push(signal)
    return list.call(this, signal)
  })

  const screen = mountTravelPlan(t, QueryProbe)
  const render = (testCase) => screen.render(TravelPlanFakeDataSourceProvider, { key: testCase, testCase })
  const waitForResponse = () => act(async () => t.mock.timers.tick(900))

  await render('initial-error')
  const first = screen.current
  assert.equal(first.execution.isPending, true)
  assert.equal(signals.length, 1)

  await render('empty')
  assert.equal(signals[0].aborted, true)
  assert.notEqual(screen.current.useCase, first.useCase)
  assert.notEqual(screen.current.repository, first.repository)
  await waitForResponse()
  assert.equal(screen.current.execution.isSuccess, true)
  assert.deepEqual(screen.current.execution.data, [])
  assert.equal(screen.current.execution.failureId, undefined)

  await render('initial-error')
  const { useCase, repository } = screen.current
  assert.notEqual(useCase, first.useCase)
  assert.notEqual(repository, first.repository)
  await waitForResponse()
  assert.equal(screen.current.execution.isError, true)
  const { failureId } = screen.current.execution

  await render('initial-error')
  assert.equal(screen.current.useCase, useCase)
  assert.equal(screen.current.repository, repository)
  assert.equal(screen.current.execution.failureId, failureId)

  await act(async () => assert.equal(screen.current.execution.refresh(), true))
  await waitForResponse()
  assert.equal(screen.current.execution.isSuccess, true)
  assert.equal(screen.current.execution.data.length, 5)
  assert.equal(screen.current.execution.failureId, undefined)
})

function UseCaseProbe({ capture }) {
  const useCase = useTravelPlanListUseCase()
  useLayoutEffect(() => capture({ useCase }), [capture, useCase])
  return null
}

function QueryProbe({ capture }) {
  const repository = useTravelPlanRepository()
  const useCase = useTravelPlanListUseCase()
  const execution = useQueryExecution(useCase)
  useLayoutEffect(() => capture({ repository, useCase, execution }), [capture, repository, useCase, execution])
  return null
}

function mountTravelPlan(t, Probe) {
  const root = createRoot(window.document.createElement('div'))
  t.after(() => act(async () => root.unmount()))
  let current

  function capture(snapshot) {
    current = snapshot
  }

  function render(Provider, props) {
    return act(async () => root.render(createElement(
        StrictMode,
        null,
        createElement(Provider, props, createElement(Probe, { capture })),
    )))
  }

  return {
    get current() {
      return current
    },
    render,
  }
}

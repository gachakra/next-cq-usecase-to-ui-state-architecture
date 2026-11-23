import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useLayoutEffect } from 'react'
import { useQueryExecution } from '../src/query/useQueryExecution.ts'

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

const compositionRoot = new URL(
    '../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/',
    import.meta.url,
)
const httpComposition = new URL('useTravelPlanHttpUseCase.ts', compositionRoot)
const fakeComposition = new URL('testing/useTravelPlanFakeUseCase.ts', compositionRoot)

// Next 用の拡張子なし import を Node でこのモジュールを読み込む間だけ解決する。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((context.parentURL === httpComposition.href || context.parentURL === fakeComposition.href)
        && specifier.startsWith('../')) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  },
})
const { useTravelPlanHttpUseCase } = await import(httpComposition.href)
const { useTravelPlanFakeUseCase } = await import(fakeComposition.href)
resolver.deregister()

test('Strict Mode、通常の再描画、更新で同じ取得元を保持し、新しい画面では別の取得元を作る', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url)
    return Response.json([])
  })

  const root = createRoot(window.document.createElement('div'))
  t.after(() => act(async () => root.unmount()))
  let current

  function TravelPlanProbe() {
    const useCase = useTravelPlanHttpUseCase()
    const execution = useQueryExecution(useCase)
    useLayoutEffect(() => {
      current = { useCase, execution }
    }, [useCase, execution])
    return null
  }

  const render = (key) => act(async () => {
    root.render(createElement(StrictMode, null, createElement(TravelPlanProbe, { key })))
  })

  await render('first')
  const { useCase } = current
  assert.equal(current.execution.isSuccess, true)
  assert.equal(urls.length, 1)

  await render('first')
  assert.equal(current.useCase, useCase)
  assert.equal(urls.length, 1)

  await act(async () => assert.equal(current.execution.refresh(), true))
  assert.equal(current.useCase, useCase)
  assert.equal(current.execution.isSuccess, true)
  assert.equal(urls.length, 2)

  await render('next')
  assert.notEqual(current.useCase, useCase)
  assert.deepEqual(urls, Array(3).fill('/api/travel-plans'))
})

test('Strict Mode の最初の cleanup や Case の変更で Fake の応答順と画面状態が混ざらない', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const root = createRoot(window.document.createElement('div'))
  t.after(() => act(async () => root.unmount()))
  let current

  function TestCaseProbe({ testCase }) {
    const useCase = useTravelPlanFakeUseCase(testCase)
    const execution = useQueryExecution(useCase)
    useLayoutEffect(() => {
      current = { useCase, execution }
    }, [useCase, execution])
    return null
  }

  const render = (testCase) => act(async () => {
    root.render(createElement(StrictMode, null, createElement(TestCaseProbe, { key: testCase, testCase })))
  })
  const waitForResponse = () => act(async () => t.mock.timers.tick(900))

  await render('initial-error')
  const firstUseCase = current.useCase
  assert.equal(current.execution.isPending, true)

  await render('empty')
  assert.notEqual(current.useCase, firstUseCase)
  await waitForResponse()
  assert.equal(current.execution.isSuccess, true)
  assert.deepEqual(current.execution.data, [])
  assert.equal(current.execution.failureId, undefined)

  await render('initial-error')
  const { useCase } = current
  assert.notEqual(useCase, firstUseCase)
  await waitForResponse()
  assert.equal(current.execution.isError, true)
  const { failureId } = current.execution

  await render('initial-error')
  assert.equal(current.useCase, useCase)
  assert.equal(current.execution.failureId, failureId)

  await act(async () => assert.equal(current.execution.refresh(), true))
  await waitForResponse()
  assert.equal(current.execution.isSuccess, true)
  assert.equal(current.execution.data.length, 5)
  assert.equal(current.execution.failureId, undefined)
})

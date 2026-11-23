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

const compositionModule = new URL(
    '../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/useTravelPlanHttpUseCase.ts',
    import.meta.url,
)

// Next 用の拡張子なし import を Node でこのモジュールを読み込む間だけ解決する。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === compositionModule.href && specifier.startsWith('../')) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  },
})
const { useTravelPlanHttpUseCase } = await import(compositionModule.href)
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

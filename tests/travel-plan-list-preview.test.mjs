import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useLayoutEffect } from 'react'
import { createPlanListPreviewRepository } from '../src/dev/travel-plan-preview/infrastructure/createPlanListPreviewRepository.ts'
import { useQueryExecution } from '../src/query/useQueryExecution.ts'

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

const compositionModule = new URL('../src/dev/travel-plan-preview/composition/useTravelPlanListPreviewUseCase.ts', import.meta.url)

// Next 用の import を、このモジュールを Node で読み込む間だけ解決する。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === compositionModule.href) {
      if (specifier.startsWith('@/')) {
        const target = new URL('../src/' + specifier.slice(2) + '.ts', import.meta.url)
        return nextResolve(target.href, context)
      }
      if (specifier.startsWith('../')) {
        return nextResolve(specifier + '.ts', context)
      }
    }
    return nextResolve(specifier, context)
  },
})
const { useTravelPlanListPreviewUseCase } = await import(compositionModule.href)
resolver.deregister()

function mountPreview(t) {
  const container = window.document.createElement('div')
  const root = createRoot(container)
  let current

  function PreviewProbe({ scenario }) {
    const useCase = useTravelPlanListPreviewUseCase(scenario)
    const execution = useQueryExecution(useCase)
    useLayoutEffect(() => {
      current = { useCase, execution }
    }, [useCase, execution])
    return null
  }

  function render(scenario) {
    return act(async () => {
      root.render(createElement(StrictMode, null, createElement(PreviewProbe, { scenario })))
    })
  }

  t.after(() => act(async () => root.unmount()))

  return {
    get current() {
      return current
    },
    render,
  }
}

test('Strict Mode と通常の再描画を経ても同じシナリオの UseCase と試行回数を保持する', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url)
    return Response.json([])
  })

  const preview = mountPreview(t)
  await preview.render('normal')
  const { useCase } = preview.current
  assert.equal(preview.current.execution.isSuccess, true)
  assert.deepEqual(urls, ['/api/dev/travel-plans?scenario=normal&attempt=1'])

  await preview.render('normal')
  assert.equal(preview.current.useCase, useCase)
  assert.equal(urls.length, 1)

  await act(async () => {
    assert.equal(preview.current.execution.refresh(), true)
  })
  assert.equal(preview.current.useCase, useCase)
  assert.deepEqual(urls, [
    '/api/dev/travel-plans?scenario=normal&attempt=1',
    '/api/dev/travel-plans?scenario=normal&attempt=2',
  ])

  const anotherPreview = mountPreview(t)
  await anotherPreview.render('normal')
  assert.notEqual(anotherPreview.current.useCase, useCase)
  assert.equal(urls.at(-1), '/api/dev/travel-plans?scenario=normal&attempt=1')
})

test('シナリオを切り替えると新しい取得元に移り、旧結果を無視する', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    const response = Promise.withResolvers()
    calls.push({ url, signal, resolve: response.resolve })
    return response.promise
  })

  const preview = mountPreview(t)
  await preview.render('normal')
  const previousUseCase = preview.current.useCase
  assert.equal(preview.current.execution.isPending, true)

  await preview.render('empty')
  assert.notEqual(preview.current.useCase, previousUseCase)
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(calls[1].signal.aborted, false)

  await act(async () => calls[1].resolve(Response.json([])))
  await act(async () => calls[0].resolve(Response.json([{ id: 'stale' }])))
  assert.deepEqual(preview.current.execution.data, [])
  assert.equal(preview.current.execution.isSuccess, true)

  await preview.render('normal')
  assert.notEqual(preview.current.useCase, previousUseCase)
  await act(async () => calls[2].resolve(Response.json([{ id: 'current' }])))
  assert.deepEqual(preview.current.execution.data, [{ id: 'current' }])
  assert.deepEqual(calls.map(({ url }) => url), [
    '/api/dev/travel-plans?scenario=normal&attempt=1',
    '/api/dev/travel-plans?scenario=empty&attempt=1',
    '/api/dev/travel-plans?scenario=normal&attempt=1',
  ])
})

test('Previewは通信条件を維持し、HTTP成功と失敗で試行回数を進める', async () => {
  const { signal } = new AbortController()
  const urls = []
  const statusCodes = [200, 503, 503, 200]
  const repository = createPlanListPreviewRepository('refresh-error', async (url, options) => {
    urls.push(url)
    assert.deepEqual(options, { cache: 'no-store', signal })
    return Response.json([], { status: statusCodes.shift() })
  })

  assert.deepEqual(await repository.list(signal), [])
  await assert.rejects(repository.list(signal), /HTTP 503/)
  await assert.rejects(repository.list(signal), /HTTP 503/)
  assert.deepEqual(await repository.list(signal), [])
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
  const repository = createPlanListPreviewRepository('error', async (url) => {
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

  const inFlight = repository.list(controller.signal)
  await readBody.promise
  controller.abort()
  body.resolve([])
  await assert.rejects(inFlight, { name: 'AbortError' })
  await assert.rejects(repository.list(controller.signal), { name: 'AbortError' })
  const { signal } = new AbortController()
  await assert.rejects(repository.list(signal), /通信失敗/)
  await assert.rejects(repository.list(signal), SyntaxError)
  assert.deepEqual(await repository.list(signal), [])

  assert.deepEqual(urls, Array(4).fill('/api/dev/travel-plans?scenario=error&attempt=1'))
})

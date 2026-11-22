import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createPlanListPreviewDataSource } from '../src/features/travel-plans/createPlanListPreviewDataSource.ts'

const useCaseModule = new URL('../src/features/travel-plans/useTravelPlanListUseCase.ts', import.meta.url)

// アプリと同じソースを Node で読むため、取得元の拡張子なし import をこの読み込み中だけ解決する。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === useCaseModule.href && specifier === './createPlanListPreviewDataSource') {
      return nextResolve('./createPlanListPreviewDataSource.ts', context)
    }
    return nextResolve(specifier, context)
  },
})
const { useTravelPlanListUseCase } = await import(useCaseModule.href)
resolver.deregister()

function renderUseCase(scenario) {
  let useCase
  function UseCaseProbe() {
    useCase = useTravelPlanListUseCase(scenario)
    return null
  }

  renderToStaticMarkup(createElement(UseCaseProbe))
  return useCase
}

test('UseCaseはOptionsなしで実行でき、指定時は同じSignalをfetchへ伝える', async (t) => {
  const plans = [{ id: 'second' }, { id: 'first' }]
  const { signal } = new AbortController()
  const fetchPreview = t.mock.method(globalThis, 'fetch', async () => Response.json(plans))
  const useCase = renderUseCase('normal')

  assert.deepEqual(await useCase.execute(), plans)
  assert.deepEqual(await useCase.execute({ signal }), plans)
  assert.deepEqual(await useCase.execute({}), plans)

  const options = fetchPreview.mock.calls.map(({ arguments: [, init] }) => init)
  assert.deepEqual(options, [
    { cache: 'no-store', signal: undefined },
    { cache: 'no-store', signal },
    { cache: 'no-store', signal: undefined },
  ])
})

test('UseCaseは通信開始前と通信中の中断を尊重し、旧結果を返さない', async (t) => {
  const controller = new AbortController()
  const response = Promise.withResolvers()
  const reason = new Error('中断')
  const fetchPreview = t.mock.method(globalThis, 'fetch', () => response.promise)
  const useCase = renderUseCase('normal')
  const invocation = { signal: controller.signal }
  const inFlight = useCase.execute(invocation)

  controller.abort(reason)
  response.resolve(Response.json([]))

  await assert.rejects(inFlight, (caught) => caught === reason)
  await assert.rejects(useCase.execute(invocation), (caught) => caught === reason)
  assert.equal(fetchPreview.mock.callCount(), 1)
})

test('UseCaseは取得失敗を伝え、別のシナリオの取得元は独自の試行回数を持つ', async (t) => {
  const error = new Error('通信失敗')
  const fetchPreview = t.mock.method(globalThis, 'fetch', (url) => {
    if (url.includes('scenario=error')) {
      throw error
    }
    return Promise.resolve(Response.json([]))
  })
  const failing = renderUseCase('error')
  const empty = renderUseCase('empty')

  await assert.rejects(failing.execute(), (caught) => caught === error)
  assert.deepEqual(await empty.execute(), [])
  await assert.rejects(failing.execute(), (caught) => caught === error)
  assert.deepEqual(await empty.execute(), [])

  assert.deepEqual(fetchPreview.mock.calls.map(({ arguments: [url] }) => url), [
    '/api/dev/travel-plans?scenario=error&attempt=1',
    '/api/dev/travel-plans?scenario=empty&attempt=1',
    '/api/dev/travel-plans?scenario=error&attempt=1',
    '/api/dev/travel-plans?scenario=empty&attempt=2',
  ])
})

test('Previewは通信条件を維持し、HTTP成功と失敗で試行回数を進める', async () => {
  const { signal } = new AbortController()
  const urls = []
  const statusCodes = [200, 503, 503, 200]
  const readPlans = createPlanListPreviewDataSource('refresh-error', async (url, options) => {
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
  const readPlans = createPlanListPreviewDataSource('error', async (url) => {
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

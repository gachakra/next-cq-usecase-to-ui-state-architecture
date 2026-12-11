import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode } from 'react'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const sourceRoot = new URL('../src/', import.meta.url)
const noticeModule = 'data:text/javascript,export const notices=[];export const toast={error(message,options){notices.push({message,options})}}'
const ui = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href) && specifier === 'react-toastify') {
      return nextResolve(noticeModule, context)
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith(sourceRoot.href) && url.endsWith('.module.css')) {
      return { format: 'module', source: 'export default {}', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
const loader = registerApplicationModules()
const { PlanDetail } = await import('../src/ui/components/TravelPlan/PlanDetail/PlanDetail.tsx')
const { TravelPlanRepositoryProvider } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanRepositoryProvider.tsx')
const { TravelPlanFindUseCaseError } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanFindUseCaseError.ts')
const { TravelPlanRepositoryError } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError.ts')
const { HttpApiError } = await import('../src/support/Http/errors/HttpApiError.ts')
const { notices } = await import(noticeModule)
loader.deregister()
ui.deregister()

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.ResizeObserver = window.ResizeObserver
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

const firstId = '019a0000-0000-7000-8000-000000000001'
const secondId = '019a0000-0000-7000-8000-000000000002'
const firstPlan = {
  id: firstId,
  title: '海と山',
  destinationRegionIds: ['okinawa', 'kyushu'],
  startDate: '2026-12-11',
  endDate: '2026-12-11',
  description: '  海\n山  ',
  highlights: ['海', '海', '山'],
}
const secondPlan = { ...firstPlan, id: secondId, title: '別の旅', endDate: undefined, description: undefined, highlights: [] }
const unavailable = TravelPlanFindUseCaseError.from(TravelPlanRepositoryError.from(new HttpApiError(new Error('private'), 503)))

async function mount(t, repository) {
  notices.length = 0
  const calls = []
  repository ??= {
    find(id, signal) {
      const deferred = Promise.withResolvers()
      calls.push({ id, signal, ...deferred })
      return deferred.promise
    },
  }
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let mounted = true
  function render(id = firstId) {
    return act(async () => root.render(createElement(StrictMode, null,
        createElement('header', null, createElement('button', { id: 'outside' }, 'header')),
        createElement(TravelPlanRepositoryProvider, { repository },
            createElement(PlanDetail, { id })))))
  }
  async function unmount() {
    if (mounted) {
      await act(async () => root.unmount())
      container.remove()
      mounted = false
    }
  }
  t.after(unmount)
  await render()
  return {
    render,
    unmount,
    calls,
    title: () => container.querySelector('#travel-plan-title').textContent,
    description: () => container.querySelector('section[aria-labelledby="travel-plan-description-title"] p').textContent,
    highlights: () => [...container.querySelectorAll('article li')].map(item => item.textContent),
    dates: () => [...container.querySelectorAll('dd')].map(item => item.textContent),
    edit: () => container.querySelector('[role="link"]'),
    refresh: () => container.querySelector('button[aria-label="旅行プランを更新"]'),
    status: () => container.querySelector('[role="status"]'),
    outside: () => container.querySelector('#outside'),
    error: () => container.querySelector('[role="alert"]'),
    text: () => container.textContent,
  }
}

test('Detail の初回 / 保持 / 失敗 / Retry / Recovery と status Focus の寿命', async t => {
  const view = await mount(t)
  assert.equal(view.calls.length, 1)
  assert.equal(view.calls[0].id, firstId)
  assert.equal(view.title(), '')
  assert.equal(view.description(), '')
  assert.deepEqual(view.dates(), ['', ''])
  assert.equal(view.edit(), null)
  assert.equal(view.refresh().disabled, true)
  assert.equal(document.activeElement, document.body)

  await act(async () => view.calls[0].resolve(firstPlan))
  assert.equal(view.title(), firstPlan.title)
  assert.equal(view.description(), firstPlan.description)
  assert.deepEqual(view.highlights(), firstPlan.highlights)
  assert.equal(view.edit().getAttribute('aria-disabled'), 'true')
  const edit = view.edit()
  const refresh = view.refresh()
  refresh.focus()
  await act(async () => refresh.click())
  assert.equal(view.calls.length, 2)
  assert.equal(view.title(), firstPlan.title)
  assert.equal(view.edit(), edit)
  assert.equal(refresh.disabled, true)
  assert.equal(refresh.getAttribute('aria-busy'), 'true')
  assert.equal(document.activeElement, view.status())
  await act(async () => view.calls[1].reject(unavailable))
  assert.equal(view.title(), '')
  assert.equal(view.description(), '')
  assert.equal(view.edit(), null)
  assert.equal(document.activeElement, refresh)
  assert.match(view.error().textContent, /現在、旅行プランを読み込めません/)
  assert.equal(notices.length, 1)
  assert.equal(notices[0].message, unavailable.userMessage)

  await act(async () => refresh.click())
  assert.equal(view.error(), null)
  assert.equal(document.activeElement, view.status())
  view.outside().focus()
  await act(async () => view.calls[2].reject(unavailable))
  assert.equal(document.activeElement, view.outside())
  assert.equal(notices.length, 2)

  refresh.focus()
  await act(async () => refresh.click())
  await act(async () => view.calls[3].resolve({ ...firstPlan, title: '復旧', endDate: undefined, description: '', highlights: [] }))
  assert.equal(document.activeElement, refresh)
  assert.equal(view.title(), '復旧')
  assert.deepEqual(view.dates(), [firstPlan.startDate, '未定'])
  assert.equal(view.description(), 'まだ説明はありません。')
  assert.match(view.text(), /ハイライトはまだありません。/)
  assert.equal(view.error(), null)
  assert.equal(notices.length, 2)
})

test('同一 mount で ID を切り替えると旧 Scope の Data / Focus / Error を引き継がない', async t => {
  const view = await mount(t)
  await act(async () => view.calls[0].resolve(firstPlan))
  view.refresh().focus()
  await act(async () => view.refresh().click())
  assert.equal(document.activeElement, view.status())
  await view.render(secondId)
  assert.equal(view.calls[1].signal.aborted, true)
  assert.equal(view.calls[2].id, secondId)
  assert.equal(view.title(), '')
  assert.equal(document.activeElement, document.body)
  await act(async () => view.calls[1].reject(unavailable))
  assert.equal(notices.length, 0)
  await act(async () => view.calls[2].resolve(secondPlan))
  assert.equal(view.title(), secondPlan.title)
  assert.equal(document.activeElement, document.body)
  await view.render(firstId)
  assert.equal(view.calls[3].id, firstId)
  await act(async () => view.calls[3].resolve(firstPlan))
  assert.equal(view.title(), firstPlan.title)
  assert.notEqual(document.activeElement, view.refresh())
  await view.unmount()
})

test('東京の暦日更新は同じ Query Scope / ID のまま通信なしで期間ラベルを変える', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-10T14:59:59.000Z') })
  const originalSet = window.setTimeout
  const originalClear = window.clearTimeout
  let serial = 0
  const scheduled = new Map()
  t.mock.method(window, 'setTimeout', (callback, ms, ...args) => {
    if (ms === 1000 || ms === 60_000) {
      const handle = --serial
      scheduled.set(handle, { ms, run: () => callback(...args) })
      return handle
    }
    return originalSet.call(window, callback, ms, ...args)
  })
  t.mock.method(window, 'clearTimeout', handle => {
    if (!scheduled.delete(handle) && handle >= 0) {
      originalClear.call(window, handle)
    }
  })
  const view = await mount(t)
  await act(async () => view.calls[0].resolve(firstPlan))
  assert.match(view.text(), /今後/)
  assert.equal([...scheduled.values()][0].ms, 1000)
  t.mock.timers.setTime(Date.parse('2026-12-10T15:00:00.000Z'))
  await act(async () => {
    const timer = [...scheduled.values()][0]
    timer.run()
  })
  assert.match(view.text(), /期間中/)
  assert.equal(view.calls.length, 1)
  t.mock.timers.setTime(Date.parse('2026-12-11T15:00:00.000Z'))
  await act(async () => window.dispatchEvent(new window.Event('pageshow')))
  assert.match(view.text(), /過去/)
  assert.equal(view.calls.length, 1)
  t.mock.timers.setTime(Date.parse('2026-12-10T15:00:00.000Z'))
  await act(async () => document.dispatchEvent(new window.Event('visibilitychange')))
  assert.match(view.text(), /期間中/)
  assert.equal(view.calls.length, 1)
  await view.unmount()
  assert.equal(scheduled.size, 0)
})

test('同一 Data / Error の即時 Refresh は余分な Focus intent を残さない', async t => {
  let calls = 0
  let failed = false
  const repository = {
    find() {
      calls += 1
      return failed ? Promise.reject(unavailable) : Promise.resolve(firstPlan)
    },
  }
  const view = await mount(t, repository)
  assert.equal(view.title(), firstPlan.title)
  const refresh = view.refresh()
  refresh.focus()
  await act(async () => {
    refresh.click()
    await setImmediate()
  })
  assert.equal(calls, 2)
  assert.equal(document.activeElement, refresh)
  failed = true
  await act(async () => {
    refresh.click()
    await setImmediate()
  })
  assert.ok(view.error())
  await act(async () => {
    refresh.click()
    await setImmediate()
  })
  assert.equal(notices.length, 2)
  refresh.blur()
  await view.render(secondId)
  assert.equal(calls, 5)
  assert.notEqual(document.activeElement, refresh)
})


test('Detail の通知 Close は発行 Scope 内でのみ Focus を復帰し、A → B → A や unmount を越えない', async t => {
  const view = await mount(t)
  const noticeContainer = document.createElement('div')
  document.body.append(noticeContainer)
  const noticeRoot = createRoot(noticeContainer)
  t.after(async () => {
    await act(async () => noticeRoot.unmount())
    noticeContainer.remove()
  })
  let closed = 0

  async function closeNotice(notice) {
    // Toastify の配送だけを代替し、Toast.error が構成した実 NotificationClose を操作する。
    await act(async () => noticeRoot.render(notice.options.closeButton({
      closeToast: () => { closed += 1 },
    })))
    const button = noticeContainer.querySelector('button')
    button.focus()
    assert.equal(document.activeElement, button)
    await act(async () => button.click())
  }

  await act(async () => view.calls[0].reject(unavailable))
  const firstNotice = notices[0]
  assert.ok(firstNotice)
  await act(async () => view.refresh().click())
  await act(async () => view.calls[1].resolve(firstPlan))
  await closeNotice(firstNotice)
  assert.equal(document.activeElement, view.refresh())

  await act(async () => view.refresh().click())
  await act(async () => view.calls[2].reject(unavailable))
  const oldNotice = notices[1]
  await view.render(secondId)
  await act(async () => view.calls[3].resolve(secondPlan))
  await closeNotice(oldNotice)
  assert.notEqual(document.activeElement, view.refresh())

  await view.render(firstId)
  await act(async () => view.calls[4].reject(unavailable))
  await closeNotice(oldNotice)
  assert.notEqual(document.activeElement, view.refresh())

  const currentNotice = notices[2]
  await act(async () => view.refresh().click())
  await closeNotice(currentNotice)
  assert.notEqual(document.activeElement, view.refresh())
  await act(async () => view.calls[5].resolve(firstPlan))
  await closeNotice(currentNotice)
  assert.equal(document.activeElement, view.refresh())

  const previousRefresh = view.refresh()
  await view.unmount()
  await closeNotice(currentNotice)
  assert.notEqual(document.activeElement, previousRefresh)
  assert.equal(closed, 6)
})

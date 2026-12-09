import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode } from 'react'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'
import { adapters } from './support/planCreateUiAdapters.mjs'

const sourceRoot = new URL('../src/', import.meta.url)
const adapterUrl = new URL('./support/planCreateUiAdapters.mjs', import.meta.url).href
const ui = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href)
        && ['next/navigation', 'next/link', 'react-toastify'].includes(specifier)) {
      return nextResolve(adapterUrl, context)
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
const resolver = registerApplicationModules()
const { PlanCreate } = await import('../src/ui/components/TravelPlan/PlanCreate/PlanCreate.tsx')
const { TravelPlanRepositoryProvider } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanRepositoryProvider.tsx')
resolver.deregister()
ui.deregister()

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

// 実 Next Router / Toast / native modal / clock の動作は Browser 診断で別途検証。
// この test は実 Form / UseCase / Command / Watcher と外部操作境界を接続する。
async function mount(t) {
  const calls = []
  const navigation = []
  const notices = []
  adapters.navigation = path => navigation.push(path)
  adapters.notice = (kind, message) => notices.push({ kind, message })
  const repository = {
    create(content) {
      const deferred = Promise.withResolvers()
      calls.push({ content, ...deferred })
      return deferred.promise
    },
  }
  const timers = new Map()
  const originalSet = window.setTimeout
  const originalClear = window.clearTimeout
  let nextTimer = 0
  window.setTimeout = (callback, ms, ...args) => {
    if (ms !== 15_000) {
      return originalSet.call(window, callback, ms, ...args)
    }
    const handle = --nextTimer
    timers.set(handle, () => callback(...args))
    return handle
  }
  window.clearTimeout = handle => {
    if (!timers.delete(handle) && handle >= 0) {
      originalClear.call(window, handle)
    }
  }
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let mounted = true
  async function unmount() {
    if (mounted) {
      await act(async () => root.unmount())
      mounted = false
    }
  }
  t.after(async () => {
    try {
      await unmount()
      assert.equal(timers.size, 0)
    }
    finally {
      container.remove()
      window.setTimeout = originalSet
      window.clearTimeout = originalClear
    }
  })
  await act(async () => root.render(createElement(StrictMode, null,
      createElement(TravelPlanRepositoryProvider, { repository },
          createElement(PlanCreate, { initialRegionIds: ['kansai'] })))))
  const query = selector => container.querySelector(selector)
  const submit = () => query('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
  async function fill(selector, value) {
    await act(async () => {
      const input = query(selector)
      const prototype = input instanceof window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value)
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
      input.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
  }
  const createButton = () => query('button[type="submit"]')
  const retryButton = () => Array.from(container.querySelectorAll('button')).find(button => button.textContent === '一覧へ移動')
  async function expireNavigation() {
    assert.equal(timers.size, 1)
    const [handle, callback] = timers.entries().next().value
    timers.delete(handle)
    await act(async () => callback())
  }
  return { calls, navigation, notices, timers, query, submit, fill, createButton, retryButton, expireNavigation, unmount }
}

test('Create の同期再入拒否・失敗入力保持と再送・成功後の Navigation-only retry', async t => {
  const view = await mount(t)
  assert.equal(view.createButton().disabled, true)
  await act(async () => view.submit())
  assert.equal(view.calls.length, 0)
  await view.fill('input[type="text"]', ' 手動タイトル ')
  await view.fill('input[type="date"][required]', '2027-04-10')
  await view.fill('textarea', ' 旅の説明 ')
  assert.equal(view.createButton().disabled, false)
  await act(async () => {
    view.submit()
    view.submit()
  })
  assert.equal(view.calls.length, 1)
  assert.equal(view.createButton().disabled, true)
  assert.ok(view.query('dialog'))
  await act(async () => view.calls[0].reject(new TypeError('private diagnostic')))
  assert.equal(view.query('dialog'), null)
  assert.equal(view.createButton().disabled, false)
  assert.equal(view.query('input[type="text"]').value, ' 手動タイトル ')
  assert.equal(view.query('textarea').value, ' 旅の説明 ')
  assert.equal(view.notices[0].kind, 'error')
  assert.ok(!view.notices[0].message.includes('private diagnostic'))
  assert.deepEqual(view.navigation, [])

  await act(async () => view.submit())
  assert.equal(view.calls.length, 2)
  assert.deepEqual(view.calls[0].content, view.calls[1].content)
  await act(async () => view.calls[1].resolve({ ...view.calls[1].content, id: 'created' }))
  assert.ok(view.query('dialog'))
  assert.equal(view.createButton().disabled, true)
  assert.deepEqual(view.navigation, ['/travel-plans'])
  assert.equal(view.notices[1].kind, 'success')

  await view.expireNavigation()
  assert.equal(view.query('dialog'), null)
  assert.ok(view.retryButton())
  assert.equal(view.query('form > fieldset').disabled, true)
  await act(async () => view.submit())
  assert.equal(view.calls.length, 2)
  await act(async () => view.retryButton().click())
  assert.deepEqual(view.navigation, ['/travel-plans', '/travel-plans'])
  assert.ok(view.query('dialog'))
  assert.equal(view.calls.length, 2)
  assert.equal(view.notices.length, 2)
  assert.equal(view.timers.size, 1)
  await view.unmount()
  assert.equal(view.timers.size, 0)
  assert.equal(document.documentElement.style.overflow, '')
})

test('日付は入力中に交換せず、Focus 離脱または submit で確定した期間を送る', async t => {
  const view = await mount(t)
  const start = 'input[type="date"][required]'
  const end = 'input[type="date"]:not([required])'
  await view.fill(start, '2027-04-20')
  await view.fill(end, '2027-05-10')
  await act(async () => view.query(end).focus())
  await view.fill(end, '2027-04-10')
  await view.fill(end, '2027-03-10')
  assert.equal(view.query(start).value, '2027-04-20')
  assert.equal(view.query(end).value, '2027-03-10')
  assert.equal(view.createButton().disabled, false)
  await act(async () => view.query('textarea').focus())
  assert.equal(view.query(start).value, '2027-03-10')
  assert.equal(view.query(end).value, '2027-04-20')

  await act(async () => view.query(start).focus())
  await view.fill(start, '2027-06-10')
  assert.equal(view.query(end).value, '2027-04-20')
  await act(async () => view.submit())
  assert.equal(view.calls.length, 1)
  assert.equal(view.calls[0].content.startDate, '2027-04-20')
  assert.equal(view.calls[0].content.endDate, '2027-06-10')
  await act(async () => view.calls[0].reject(new Error('test failure')))
  assert.equal(view.query(start).value, '2027-04-20')
  assert.equal(view.query(end).value, '2027-06-10')
})

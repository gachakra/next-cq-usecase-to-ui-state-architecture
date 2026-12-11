import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useLayoutEffect, useRef } from 'react'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const loader = registerApplicationModules()
const { useQueryRefreshFocus } = await import('../src/ui/support/interaction/useQueryRefreshFocus.ts')
const { useQueryExecution } = await import('../src/framework/cq-execution/query/useQueryExecution.ts')
loader.deregister()
after(() => window.happyDOM.close())

async function mount(t) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let refresh
  let accepted = true
  let attempts = 0
  const scopeId = Symbol()
  let outcomeId = Symbol()

  function Probe({ pending, success, restoreFailure }) {
    const trigger = useRef(null)
    const heading = useRef(null)
    const refreshWithFocus = useQueryRefreshFocus({
      scopeId,
      outcomeId,
      isPending: pending,
      isSuccess: success,
      refresh() {
        attempts += 1
        return accepted
      },
    }, trigger, isSuccess => isSuccess
        ? heading.current
        : restoreFailure ? trigger.current : undefined)
    useLayoutEffect(() => { refresh = refreshWithFocus }, [refreshWithFocus])
    return createElement('main', null,
        createElement('h2', { ref: heading, tabIndex: -1 }, 'result'),
        createElement('button', { id: 'header' }, 'header'),
        createElement('button', { id: 'trigger', ref: trigger }, 'refresh'))
  }

  async function render(pending, success, restoreFailure = true) {
    if (!pending) {
      outcomeId = Symbol()
    }
    await act(async () => root.render(createElement(StrictMode, null,
        createElement(Probe, { pending, success, restoreFailure }))))
  }

  t.after(async () => {
    await act(async () => root.unmount())
    container.remove()
  })
  const trigger = () => container.querySelector('#trigger')
  await render(false, false)
  return {
    render,
    trigger,
    header: () => container.querySelector('#header'),
    heading: () => container.querySelector('h2'),
    refresh: () => refresh(),
    reject: () => { accepted = false },
    get attempts() { return attempts },
  }
}

test('受理した Refresh の Focus intent は一度だけ消費し、最新の成否別移動先を使う', async t => {
  const view = await mount(t)
  view.trigger().focus()
  assert.equal(view.refresh(), true)
  await view.render(true, false)
  view.trigger().blur()
  assert.equal(document.activeElement, document.body)
  await view.render(false, true)
  assert.equal(document.activeElement, view.heading())
  view.heading().blur()
  await view.render(true, false)
  await view.render(false, true)
  assert.equal(document.activeElement, document.body)
  assert.equal(view.attempts, 1)
})

test('Refresh 中の Header への Focus 移動を尊重し、拒否した操作は intent を生成しない', async t => {
  const view = await mount(t)
  view.trigger().focus()
  assert.equal(view.refresh(), true)
  await view.render(true, false)
  view.header().focus()
  await view.render(false, true)
  assert.equal(document.activeElement, view.header())
  view.reject()
  view.trigger().focus()
  assert.equal(view.refresh(), false)
  view.trigger().blur()
  await view.render(true, false)
  await view.render(false, true)
  assert.equal(document.activeElement, document.body)
  assert.equal(view.attempts, 2)
})

test('Failure の移動先は caller が選び、登録時ではなく commit 時の policy を使う', async t => {
  const view = await mount(t)
  view.trigger().focus()
  view.refresh()
  await view.render(true, false)
  view.trigger().blur()
  await view.render(false, false, false)
  assert.equal(document.activeElement, document.body)
  view.trigger().focus()
  view.refresh()
  await view.render(true, false, false)
  view.trigger().blur()
  await view.render(false, false, true)
  assert.equal(document.activeElement, view.trigger())
})

/** Real execution and commit observation, with a stable mounted UI across source changes. */
async function mountReal(t, initialQuery) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const commits = []
  let refresh
  let mounted = true

  function Probe({ query }) {
    const execution = useQueryExecution(query)
    const trigger = useRef(null)
    const heading = useRef(null)
    const refreshWithFocus = useQueryRefreshFocus(execution, trigger, () => heading.current)
    useLayoutEffect(() => {
      commits.push(execution)
      refresh = refreshWithFocus
    }, [execution, refreshWithFocus])
    return createElement('main', null,
        createElement('h2', { ref: heading, tabIndex: -1 }, 'result'),
        createElement('button', { id: 'header' }, 'header'),
        createElement('button', { id: 'trigger', ref: trigger }, 'refresh'))
  }

  const render = query => act(async () => root.render(createElement(StrictMode, null,
      createElement(Probe, { query }))))
  async function unmount() {
    if (mounted) {
      await act(async () => root.unmount())
      container.remove()
      mounted = false
    }
  }
  t.after(unmount)
  await render(initialQuery)
  return {
    render,
    unmount,
    commits,
    get execution() { return commits.at(-1) },
    get refresh() { return refresh },
    trigger: () => container.querySelector('#trigger'),
    heading: () => container.querySelector('h2'),
    header: () => container.querySelector('#header'),
  }
}

function controlledQuery() {
  const calls = []
  const query = {
    execute({ signal }) {
      const read = Promise.withResolvers()
      calls.push({ signal, resolve: read.resolve, reject: read.reject })
      return read.promise
    },
  }
  return { query, calls }
}

for (const success of [true, false]) {
  test(`実 Query の同一 ${success ? 'Data' : 'Error'}・同一成否・Pending commit 省略でも intent を消費する`, async t => {
    const data = []
    const error = new Error('same')
    const query = { execute: () => success ? Promise.resolve(data) : Promise.reject(error) }
    const view = await mountReal(t, query)
    const before = view.execution
    const count = view.commits.length
    view.trigger().focus()
    await act(async () => {
      assert.equal(view.refresh(), true)
      assert.equal(view.refresh(), false)
      view.trigger().blur()
      assert.equal(document.activeElement, document.body)
      await setImmediate()
    })
    assert.deepEqual(view.commits.slice(count).map(state => state.isPending), [false])
    assert.equal(view.execution.isSuccess, success)
    assert.equal(view.execution.data, before.data)
    assert.equal(view.execution.error, before.error)
    assert.notEqual(view.execution.outcomeId, before.outcomeId)
    assert.equal(document.activeElement, view.heading())

    // Another caller's later refresh does not reuse the consumed intent.
    view.heading().blur()
    await act(async () => {
      assert.equal(view.execution.refresh(), true)
      await setImmediate()
    })
    assert.equal(document.activeElement, document.body)

    // A scope change after the fast refresh cannot revive the old intent.
    await view.render({ execute: () => Promise.resolve(data) })
    assert.equal(document.activeElement, document.body)
  })
}

test('実 Query の A → B → A で古い intent・後着結果・旧 Scope の refresh を引き継がない', async t => {
  const first = controlledQuery()
  const second = controlledQuery()
  const view = await mountReal(t, first.query)
  await act(async () => first.calls[0].resolve([]))
  const oldRefresh = view.refresh
  const firstScope = view.execution.scopeId
  view.trigger().focus()
  await act(async () => { assert.equal(oldRefresh(), true) })
  view.trigger().blur()
  await view.render(second.query)
  assert.equal(first.calls[1].signal.aborted, true)
  assert.notEqual(view.execution.scopeId, firstScope)
  await act(async () => first.calls[1].resolve(['stale']))
  assert.equal(view.execution.outcomeId, undefined)
  await act(async () => second.calls[0].resolve([]))
  assert.equal(document.activeElement, document.body)
  view.trigger().focus()
  assert.equal(oldRefresh(), false)
  view.trigger().blur()

  await view.render(first.query)
  assert.notEqual(view.execution.scopeId, firstScope)
  await act(async () => first.calls[2].resolve([]))
  assert.equal(document.activeElement, document.body)
  assert.equal(oldRefresh(), false)
})

test('実 Query の拒否・別 Control への Focus・外部 Refresh は intent を誤生成しない', async t => {
  const source = controlledQuery()
  const view = await mountReal(t, source.query)
  await act(async () => source.calls[0].resolve([]))
  view.trigger().focus()
  await act(async () => { assert.equal(view.refresh(), true) })
  assert.equal(view.refresh(), false)
  view.header().focus()
  await act(async () => source.calls[1].resolve([]))
  assert.equal(document.activeElement, view.header())

  view.header().blur()
  await act(async () => { assert.equal(view.execution.refresh(), true) })
  view.trigger().focus()
  assert.equal(view.refresh(), false)
  view.trigger().blur()
  await act(async () => source.calls[2].resolve([]))
  assert.equal(document.activeElement, document.body)

  // A caller without focus can supersede its previous operation only when accepted.
  view.trigger().focus()
  await act(async () => { assert.equal(view.refresh(), true) })
  view.trigger().blur()
  await view.unmount()
  assert.equal(source.calls[3].signal.aborted, true)
  await act(async () => source.calls[3].resolve([]))
  assert.equal(document.activeElement, document.body)
})

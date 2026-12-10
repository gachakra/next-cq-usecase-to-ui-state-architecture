import assert from 'node:assert/strict'
import { after, test } from 'node:test'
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
loader.deregister()
after(() => window.happyDOM.close())

async function mount(t) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let refresh
  let accepted = true
  let attempts = 0

  function Probe({ pending, success, restoreFailure }) {
    const trigger = useRef(null)
    const heading = useRef(null)
    const refreshWithFocus = useQueryRefreshFocus({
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

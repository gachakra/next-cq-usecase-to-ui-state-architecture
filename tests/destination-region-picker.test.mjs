import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useState } from 'react'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

// DOM の操作契約だけを検証する。CSS の外観・実ブラウザの default action は対象外。
const componentRoot = new URL('../src/ui/components/TravelPlan/PlanCreate/', import.meta.url)
const styles = registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith(componentRoot.href) && url.endsWith('.module.css')) {
      return { format: 'module', source: 'export default {}', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
const resolver = registerApplicationModules()
const { DestinationRegionPicker } = await import('../src/ui/components/TravelPlan/PlanCreate/DestinationRegionPicker.tsx')
resolver.deregister()
styles.deregister()

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

async function mount(t, initial = []) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const changes = []
  let submitCount = 0

  function Probe() {
    const [selectedIds, setSelectedIds] = useState(initial)
    return createElement('form', { onSubmit: event => {
      event.preventDefault()
      submitCount += 1
    } }, createElement(DestinationRegionPicker, {
      selectedIds,
      disabled: false,
      onChange: ids => {
        changes.push(ids)
        setSelectedIds(ids)
      },
    }), createElement('button', { type: 'button', id: 'outside' }, 'outside'))
  }

  t.after(async () => {
    await act(async () => root.unmount())
    container.remove()
  })
  await act(async () => root.render(createElement(StrictMode, null, createElement(Probe))))

  const input = container.querySelector('[role="combobox"]')
  const options = () => Array.from(container.querySelectorAll('[role="option"]'))
  const active = () => document.getElementById(input.getAttribute('aria-activedescendant'))
  const selected = () => Array.from(container.querySelectorAll('ul[aria-label="選択した地域"] li span')).map(el => el.textContent)
  const key = async (name, extra = {}) => {
    const event = new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...extra })
    await act(async () => input.dispatchEvent(event))
    return event
  }
  const search = async value => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
  }
  const click = async (element, detail = 0) => {
    await act(async () => element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail })))
  }
  const pointer = async (element, type, options = {}) => {
    await act(async () => element.dispatchEvent(new window.PointerEvent(type, {
      bubbles: true, cancelable: true, isPrimary: true, pointerId: 1,
      pointerType: 'touch', button: 0, clientX: 10, clientY: 10, ...options,
    })))
  }
  return { container, input, options, active, selected, key, search, click, pointer, changes, get submitCount() { return submitCount } }
}

test('候補は初期閉じ、矢印は循環、Enter は親フォームを送信せず選択を追加する', async t => {
  const view = await mount(t, ['kansai'])
  assert.equal(view.input.getAttribute('aria-expanded'), 'false')
  await act(async () => view.input.focus())
  assert.equal(view.input.getAttribute('aria-expanded'), 'true')
  assert.equal(view.options().length, 8)
  assert.ok(!view.options().some(option => option.textContent === '関西'))
  await view.key('ArrowUp')
  assert.equal(view.active().textContent, '沖縄')
  await view.key('ArrowDown')
  assert.equal(view.active().textContent, '北海道')
  assert.equal((await view.key('Enter')).defaultPrevented, true)
  assert.deepEqual(view.changes, [['kansai', 'hokkaido']])
  assert.deepEqual(view.selected(), ['関西', '北海道'])
  assert.equal(view.input.getAttribute('aria-expanded'), 'false')
  assert.equal(document.activeElement, view.input)
  assert.equal((await view.key('Enter')).defaultPrevented, true)
  assert.equal(view.submitCount, 0)
})

test('検索語の変更で active を解除し、候補なしと全選択を区別する', async t => {
  const view = await mount(t)
  await act(async () => view.input.focus())
  await view.key('ArrowDown')
  await view.search(' ＫＡＮＳＡＩ ')
  assert.deepEqual(view.options().map(option => option.textContent), ['関西'])
  assert.equal(view.input.hasAttribute('aria-activedescendant'), false)
  await view.key('Enter')
  assert.deepEqual(view.changes, [])
  await view.key('ArrowDown')
  await view.key('Enter', { isComposing: true })
  assert.deepEqual(view.changes, [])
  await view.key('Enter')
  assert.deepEqual(view.changes, [['kansai']])
  await view.search('関西')
  assert.match(view.container.textContent, /一致する選択可能な地域がありません。/)
  assert.equal((await view.key('Enter')).defaultPrevented, true)
  await view.key('Escape')
  assert.equal(view.input.getAttribute('aria-expanded'), 'false')
})

test('Touch の移動と cancel は click による選択に変換しない', async t => {
  const view = await mount(t)
  await act(async () => view.input.focus())
  const first = view.options()[0]
  await view.pointer(first, 'pointerdown')
  assert.deepEqual(view.changes, [])
  await view.pointer(first, 'pointermove', { clientY: 45 })
  await view.click(first, 1)
  assert.deepEqual(view.changes, [])
  await view.pointer(first, 'pointerdown')
  await view.pointer(first, 'pointercancel')
  await view.click(first, 1)
  assert.deepEqual(view.changes, [])
  await view.pointer(first, 'pointerdown')
  await view.pointer(first, 'pointerup')
  await view.click(first, 1)
  assert.deepEqual(view.changes, [['hokkaido']])
})

test('Keyboard 削除は次・前・検索欄へ Focus を移す', async t => {
  const view = await mount(t, ['kansai', 'chugoku', 'shikoku'])
  const button = label => view.container.querySelector(`button[aria-label="${label}を行き先から削除"]`)
  await act(async () => button('中国').focus())
  await view.click(button('中国'))
  assert.equal(document.activeElement, button('四国'))
  await view.click(button('四国'))
  assert.equal(document.activeElement, button('関西'))
  await view.click(button('関西'))
  assert.equal(document.activeElement, view.input)
  assert.deepEqual(view.selected(), [])
})

test('全選択時も Enter は親フォームへ伝えず、外側 Pointer で閉じる', async t => {
  const view = await mount(t, ['hokkaido', 'tohoku', 'kanto', 'chubu', 'kansai', 'chugoku', 'shikoku', 'kyushu', 'okinawa'])
  await act(async () => view.input.focus())
  assert.equal(view.options().length, 0)
  assert.match(view.container.textContent, /すべての地域を選択しました。/)
  assert.equal((await view.key('Enter')).defaultPrevented, true)
  await view.pointer(view.container.querySelector('#outside'), 'pointerdown')
  assert.equal(view.input.getAttribute('aria-expanded'), 'false')
})

test('detail 0 でも pointerType がある click は gesture guard を迂回しない', async t => {
  const view = await mount(t)
  await act(async () => view.input.focus())
  const first = view.options()[0]
  await view.pointer(first, 'click', { detail: 0, pointerType: 'touch' })
  assert.deepEqual(view.changes, [])
  await view.pointer(first, 'pointerdown', { pointerType: 'pen' })
  await view.pointer(first, 'pointercancel', { pointerType: 'pen' })
  await view.pointer(first, 'click', { detail: 0, pointerType: 'pen' })
  assert.deepEqual(view.changes, [])
  await view.pointer(first, 'pointerdown', { pointerType: 'touch' })
  await view.pointer(first, 'pointerup', { pointerType: 'touch' })
  await view.pointer(first, 'click', { detail: 0, pointerType: 'touch' })
  assert.deepEqual(view.changes, [['hokkaido']])
})

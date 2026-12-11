import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useState } from 'react'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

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
const { HighlightEditor } = await import('../src/ui/components/TravelPlan/PlanCreate/HighlightEditor.tsx')
const { PlanCreateDraft } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanCreateDraft.ts')
resolver.deregister()
styles.deregister()

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

async function mount(t, afterRemove) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let unmounted = false

  function Probe() {
    const [draft, setDraft] = useState(() => ['海', '山', '街'].reduce((current, value) => {
      const added = PlanCreateDraft.addHighlight(current)
      return PlanCreateDraft.changeHighlight(added, added.highlightKeys.at(-1), value)
    }, PlanCreateDraft.new([])))
    const [disabled, setDisabled] = useState(false)
    const [visible, setVisible] = useState(true)

    return createElement('section', null,
        createElement('button', { id: 'outside' }, 'outside'),
        visible && createElement(HighlightEditor, {
          rowKeys: draft.highlightKeys,
          values: draft.form.highlights,
          disabled,
          onAdd: () => setDraft(PlanCreateDraft.addHighlight),
          onChange: (key, value) => setDraft(current => PlanCreateDraft.changeHighlight(current, key, value)),
          onRemove: key => {
            setDraft(current => PlanCreateDraft.removeHighlight(current, key))
            afterRemove?.({ setDisabled, setVisible, outside: container.querySelector('#outside') })
          },
        }))
  }

  async function unmount() {
    if (!unmounted) {
      await act(async () => root.unmount())
      unmounted = true
      container.remove()
    }
  }

  t.after(unmount)
  await act(async () => root.render(createElement(StrictMode, null, createElement(Probe))))
  const rows = () => Array.from(container.querySelectorAll('input'))
  const removeButtons = () => Array.from(container.querySelectorAll('button[aria-label]'))
  const addButton = () => Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'ハイライトを追加')
  async function click(element, detail = 0) {
    await act(async () => element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail })))
  }
  async function remove(index, detail = 0) {
    const button = removeButtons()[index]
    await act(async () => button.focus())
    await click(button, detail)
  }
  return { rows, removeButtons, addButton, remove, click, container, unmount }
}

test('Highlight の Keyboard 削除は次・前・追加へ Focus を移し、残存行の identity と値を保持する', async t => {
  const view = await mount(t)
  const [first, middle, last] = view.rows()
  const [firstButton, , lastButton] = view.removeButtons()

  await view.remove(1)
  assert.deepEqual(view.rows(), [first, last])
  assert.deepEqual(view.rows().map(input => input.value), ['海', '街'])
  assert.equal(middle.isConnected, false)
  assert.equal(document.activeElement, lastButton)
  assert.equal(lastButton.getAttribute('aria-label'), 'ハイライト 2 を削除')

  await view.remove(1)
  assert.equal(document.activeElement, firstButton)
  await view.remove(0)
  assert.equal(document.activeElement, view.addButton())
  await view.click(view.addButton())
  assert.equal(view.rows()[0].value, '')
  assert.notEqual(view.rows()[0].id, first.id)
})

test('Pointer 削除は次の削除ボタンへ強制 Focus しない', async t => {
  const view = await mount(t)
  const next = view.removeButtons()[2]
  await view.remove(1, 1)
  assert.notEqual(document.activeElement, next)
})

test('削除 commit 前に別操作へ Focus が移れば復帰しない', async t => {
  const view = await mount(t, ({ outside }) => outside.focus())
  await view.remove(1)
  assert.equal(document.activeElement, view.container.querySelector('#outside'))
})

test('削除と同時に保存で disabled になれば残存行へ Focus しない', async t => {
  const view = await mount(t, ({ setDisabled }) => setDisabled(true))
  const next = view.removeButtons()[2]
  await view.remove(1)
  assert.equal(next.disabled, true)
  assert.notEqual(document.activeElement, next)
})

test('削除と同時に画面離脱した場合は旧行へ Focus しない', async t => {
  const view = await mount(t, ({ setVisible, outside }) => {
    outside.focus()
    setVisible(false)
  })
  await view.remove(1)
  assert.equal(view.rows().length, 0)
  assert.equal(document.activeElement, view.container.querySelector('#outside'))
})

test('detail 0 の実 pointer 由来 click は Keyboard 削除の Focus intent を生成しない', async t => {
  const view = await mount(t)
  const button = view.removeButtons()[1]
  const next = view.removeButtons()[2]
  await act(async () => button.focus())
  await act(async () => button.dispatchEvent(new window.PointerEvent('click', {
    bubbles: true, detail: 0, pointerType: 'pen', pointerId: 1, isPrimary: true,
  })))
  assert.deepEqual(view.rows().map(input => input.value), ['海', '街'])
  assert.notEqual(document.activeElement, next)
})

import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Window } from 'happy-dom'
import { act, createElement, startTransition, StrictMode, Suspense, useLayoutEffect } from 'react'
import { renderToString } from 'react-dom/server'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createRoot } = await import('react-dom/client')
const loader = registerApplicationModules()
const { useQueryWatcher } = await import('../src/framework/cq-execution/query/useQueryWatcher.ts')
const { useQueryExecution } = await import('../src/framework/cq-execution/query/useQueryExecution.ts')
const { UiError } = await import('../src/framework/error/UiError.ts')
after(async () => {
  loader.deregister()
  await window.happyDOM.close()
})

function mount(t, Probe) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let mounted = true
  async function unmount() {
    if (mounted) {
      await act(async () => root.unmount())
      container.remove()
      mounted = false
    }
  }
  t.after(unmount)
  return {
    container,
    render: (props, transition = false) => act(async () => {
      const tree = createElement(StrictMode, null,
          createElement(Suspense, { fallback: 'waiting' }, createElement(Probe, props)))
      if (transition) {
        startTransition(() => root.render(tree))
      }
      else {
        root.render(tree)
      }
    }),
    unmount,
  }
}

function snapshot(data, extra = {}) {
  return {
    data,
    error:       undefined,
    failureId:   undefined,
    isPending:   false,
    isSuccess:   data !== undefined,
    isError:     false,
    completedAt: undefined,
    refresh:     () => false,
    ...extra,
  }
}

function SnapshotProbe({ query, options, blocked }) {
  useQueryWatcher(query, options)
  if (blocked) {
    throw blocked
  }
  return createElement('span', null, 'ready')
}

test('初期観測・null・同一参照・保持 Data・消失後の再出現を Strict Mode で区別する', async (t) => {
  const view = mount(t, SnapshotProbe)
  const observed = []
  const data = []
  const next = []
  const options = { onDataUpdated: value => { observed.push(value) } }
  const render = (value, extra) => view.render({ query: snapshot(value, extra), options })
  await render(undefined)
  assert.deepEqual(observed, [])
  await render(data)
  assert.equal(observed[0], data)
  await render(data, { completedAt: 100, isPending: true, isSuccess: false })
  await render(data, { completedAt: 200 })
  assert.equal(observed.length, 1)
  await render(next)
  assert.equal(observed[1], next)
  await render(undefined)
  await render(next)
  await render(null)
  await render(null)
  assert.equal(observed.length, 4)
  assert.equal(observed[2], next)
  assert.equal(observed[3], null)
})

test('初期 available data と failure の Effect 再 setup は重複しない', async (t) => {
  const view = mount(t, SnapshotProbe)
  const data = []
  const observed = []
  const errors = []
  const options = {
    onDataUpdated: value => { observed.push(value) },
    onFailure:     error => { errors.push(error) },
  }
  await view.render({ query: snapshot(data), options })
  assert.equal(observed.length, 1)
  const error = new Error('private diagnostic')
  const failureId = Symbol()
  const failed = snapshot(undefined, { error, failureId, isError: true })
  await view.render({ query: failed, options })
  await view.render({ query: snapshot(undefined, { error, isPending: true }), options })
  await view.render({ query: failed, options })
  assert.equal(errors.length, 1)
  assert.ok(errors[0] instanceof UiError)
  assert.equal(errors[0].cause, error)
  assert.notEqual(errors[0].userMessage, error.message)
  assert.equal(failed.error, error)
  await view.render({ query: { ...failed, failureId: Symbol() }, options })
  assert.equal(errors.length, 2)
})

test('optional callback は未通知の現在値だけを届け、差替え・再登録で replay しない', async (t) => {
  const view = mount(t, SnapshotProbe)
  const observed = []
  const old = { onDataUpdated: data => { observed.push(['old', data]) } }
  const latest = { onDataUpdated: data => { observed.push(['latest', data]) } }
  const first = snapshot('A')
  await view.render({ query: first, options: {} })
  await view.render({ query: first, options: old })
  await view.render({ query: first, options: latest })
  await view.render({ query: first, options: {} })
  await view.render({ query: first, options: latest })
  await view.render({ query: snapshot('B'), options: latest })
  await view.render({ query: snapshot('C'), options: {} })
  await view.render({ query: snapshot('B'), options: {} })
  await view.render({ query: snapshot('B'), options: latest })
  assert.deepEqual(observed, [['old', 'A'], ['latest', 'B'], ['latest', 'B']])

  const error = new Error('failure')
  const failure = snapshot(undefined, { error, failureId: Symbol(), isError: true })
  const failures = []
  const options = { onFailure: e => { failures.push(e) } }
  await view.render({ query: failure, options: {} })
  await view.render({ query: failure, options })
  await view.render({ query: failure, options: {} })
  await view.render({ query: failure, options })
  assert.equal(failures.length, 1)
})

test('未 commit の Suspense render と SSR は通知せず、同じ観測の再表示は replay しない', async (t) => {
  const view = mount(t, SnapshotProbe)
  const observed = []
  const options = { onDataUpdated: data => { observed.push(data) } }
  const blocked = new Promise(() => {})
  const initial = { query: snapshot('initial'), options }
  assert.match(renderToString(createElement(SnapshotProbe, initial)), /ready/)
  assert.deepEqual(observed, [])
  await view.render(initial)
  await view.render({ query: snapshot('uncommitted'), options, blocked }, true)
  assert.deepEqual(observed, ['initial'])
  await view.render(initial)
  await view.render({ ...initial, blocked })
  assert.match(view.container.textContent, /waiting/)
  await view.render(initial)
  assert.deepEqual(observed, ['initial'])
  await view.render({ query: snapshot('committed'), options })
  assert.deepEqual(observed, ['initial', 'committed'])
  await view.unmount()
  const remount = mount(t, SnapshotProbe)
  await remount.render(initial)
  assert.deepEqual(observed, ['initial', 'committed', 'initial'])
})

test('Reaction の同期 throw / 非同期 rejection は診断だけを行い再通知しない', async (t) => {
  const view = mount(t, SnapshotProbe)
  const log = t.mock.method(console, 'error', () => {})
  const reactionError = new Error('reaction')
  const data = snapshot('data')
  const error = new Error('operation')
  const failed = snapshot(undefined, { error, failureId: Symbol(), isError: true })
  const options = {
    onDataUpdated() { throw reactionError },
    async onFailure() { throw reactionError },
  }
  await view.render({ query: data, options })
  await view.render({ query: data, options })
  await view.render({ query: failed, options })
  await view.render({ query: failed, options })
  assert.equal(log.mock.callCount(), 2)
  assert.ok(log.mock.calls.every(call => call.arguments[1] === reactionError))
  assert.equal(failed.error, error)
})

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

test('実 QueryExecution の retained data・scope 切替・後着・unmount を観測する', async (t) => {
  const observed = []
  const failures = []
  let execution
  function Probe({ query }) {
    const state = useQueryExecution(query)
    useLayoutEffect(() => { execution = state }, [state])
    useQueryWatcher(state, {
      onDataUpdated: data => { observed.push(data) },
      onFailure:     error => { failures.push(error) },
    })
    return null
  }
  const view = mount(t, Probe)
  const first = controlledQuery()
  const second = controlledQuery()
  const shared = []
  await view.render({ query: first.query })
  await act(async () => first.calls[0].resolve(shared))
  await act(async () => { assert.equal(execution.refresh(), true) })
  await act(async () => first.calls[1].resolve(shared))
  assert.equal(observed.length, 1)
  await act(async () => { assert.equal(execution.refresh(), true) })
  await view.render({ query: second.query })
  assert.equal(first.calls[2].signal.aborted, true)
  await act(async () => first.calls[2].reject(new Error('stale')))
  assert.equal(failures.length, 0)
  await act(async () => second.calls[0].resolve(shared))
  assert.equal(observed.length, 2)
  assert.ok(observed.every(data => data === shared))
  await act(async () => { assert.equal(execution.refresh(), true) })
  await view.unmount()
  await act(async () => second.calls[1].resolve(['late']))
  assert.equal(observed.length, 2)
})

test('実 QueryExecution の Pending commit が省略された同一 Error の連続失敗を観測する', async (t) => {
  const failures = []
  const commits = []
  function Probe({ query }) {
    const state = useQueryExecution(query)
    useLayoutEffect(() => { commits.push(state) }, [state])
    useQueryWatcher(state, { onFailure: error => { failures.push(error) } })
    return null
  }
  const view = mount(t, Probe)
  const error = new Error('same')
  await view.render({ query: { execute: () => Promise.reject(error) } })
  const count = commits.length
  await act(async () => {
    assert.equal(commits.at(-1).refresh(), true)
    await setImmediate()
  })
  assert.deepEqual(commits.slice(count).map(state => state.isPending), [false])
  assert.equal(failures.length, 2)
  assert.ok(failures.every(failure => failure.cause === error))
})

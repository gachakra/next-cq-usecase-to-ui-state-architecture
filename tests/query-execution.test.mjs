import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, useEffect, useLayoutEffect } from 'react'
import { useQueryExecution } from '../src/framework/cq-execution/query/useQueryExecution.ts'

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

function mountExecution(t) {
  const container = window.document.createElement('div')
  const root = createRoot(container)
  const commits = []
  const failures = []
  let unmounted = false

  function ExecutionProbe({ query }) {
    const execution = useQueryExecution(query)
    const { failureId } = execution
    useLayoutEffect(() => {
      commits.push(execution)
    }, [execution])
    useEffect(() => {
      if (failureId !== undefined) {
        failures.push(failureId)
      }
    }, [failureId])
    return null
  }

  function render(query) {
    return act(async () => {
      root.render(createElement(StrictMode, null, createElement(ExecutionProbe, { query })))
    })
  }

  async function unmount() {
    if (!unmounted) {
      await act(async () => root.unmount())
      unmounted = true
    }
  }

  t.after(unmount)

  return {
    get current() {
      return commits.at(-1)
    },
    commits,
    failures,
    render,
    unmount,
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

  return { calls, query }
}

function assertFlags(execution, expected) {
  const { isPending, isSuccess, isError } = execution
  assert.deepEqual({ isPending, isSuccess, isError }, expected)
}

test('厳格モードの初回取得は一度だけ実行し、再取得中はデータと完了時刻を保持する', async (t) => {
  const view = mountExecution(t)
  const { query, calls } = controlledQuery()
  const initialPlans = [{ id: 'initial' }]
  const updatedPlans = [{ id: 'updated' }]

  await view.render(query)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].signal.aborted, false)
  assertFlags(view.current, { isPending: true, isSuccess: false, isError: false })
  const scopeId = view.current.scopeId
  assert.equal(typeof scopeId, 'symbol')
  assert.equal(view.current.outcomeId, undefined)
  assert.equal(view.current.data, undefined)
  assert.equal(view.current.error, undefined)
  assert.equal(view.current.completedAt, undefined)
  assert.equal(view.current.refresh(), false)

  await act(async () => calls[0].resolve(initialPlans))
  assertFlags(view.current, { isPending: false, isSuccess: true, isError: false })
  const firstOutcome = view.current.outcomeId
  assert.equal(typeof firstOutcome, 'symbol')
  assert.equal(view.current.scopeId, scopeId)
  const completedAt = view.current.completedAt
  assert.ok(Number.isFinite(completedAt))
  assert.equal(view.current.data, initialPlans)

  await act(async () => {
    const { refresh } = view.current
    assert.equal(refresh(), true)
    assert.equal(refresh(), false)
  })
  assert.equal(calls.length, 2)
  assertFlags(view.current, { isPending: true, isSuccess: false, isError: false })
  assert.equal(view.current.data, initialPlans)
  assert.equal(view.current.scopeId, scopeId)
  assert.equal(view.current.outcomeId, firstOutcome)
  assert.equal(view.current.completedAt, completedAt)
  assert.equal(view.current.error, undefined)
  assert.equal(view.current.refresh(), false)

  await act(async () => calls[1].resolve(updatedPlans))
  assertFlags(view.current, { isPending: false, isSuccess: true, isError: false })
  assert.equal(view.current.data, updatedPlans)
  assert.equal(view.current.scopeId, scopeId)
  assert.notEqual(view.current.outcomeId, firstOutcome)
  assert.ok(view.current.completedAt >= completedAt)
})

test('失敗時にデータと時刻を消去し、再取得中にはエラーを保持して成功時に解消する', async (t) => {
  const view = mountExecution(t)
  const { query, calls } = controlledQuery()
  const sameError = new Error('更新失敗')

  await view.render(query)
  await act(async () => calls[0].resolve([{ id: 'old' }]))
  await act(async () => {
    assert.equal(view.current.refresh(), true)
  })
  await act(async () => calls[1].reject(sameError))

  assertFlags(view.current, { isPending: false, isSuccess: false, isError: true })
  assert.equal(view.current.data, undefined)
  assert.equal(view.current.completedAt, undefined)
  assert.equal(view.current.error, sameError)
  const firstFailure = view.current.failureId
  assert.equal(typeof firstFailure, 'symbol')
  assert.equal(view.current.outcomeId, firstFailure)

  await act(async () => {
    assert.equal(view.current.refresh(), true)
  })
  assertFlags(view.current, { isPending: true, isSuccess: false, isError: false })
  assert.equal(view.current.error, sameError)
  assert.equal(view.current.outcomeId, firstFailure)
  assert.equal(view.current.failureId, undefined)
  assert.deepEqual(view.failures, [firstFailure])

  await act(async () => calls[2].reject(sameError))
  assert.equal(view.current.error, sameError)
  assert.notEqual(view.current.failureId, firstFailure)
  assert.equal(view.current.outcomeId, view.current.failureId)
  assert.deepEqual(view.failures, [firstFailure, view.current.failureId])

  await act(async () => {
    assert.equal(view.current.refresh(), true)
  })
  await act(async () => calls[3].resolve([]))
  assertFlags(view.current, { isPending: false, isSuccess: true, isError: false })
  assert.deepEqual(view.current.data, [])
  assert.equal(view.current.error, undefined)
  assert.equal(view.current.failureId, undefined)
})

test('Pending がコミットされない連続失敗でも、同じ Error を個別に通知する', async (t) => {
  const view = mountExecution(t)
  const error = new Error('同じ例外')
  await view.render({ execute: () => Promise.reject(error) })

  const firstFailure = view.current.failureId
  const firstCommitCount = view.commits.length
  await act(async () => {
    assert.equal(view.current.refresh(), true)
    await setImmediate()
  })

  assert.deepEqual(view.commits.slice(firstCommitCount).map(({ isPending }) => isPending), [false])
  assert.equal(view.current.error, error)
  assert.notEqual(view.current.failureId, firstFailure)
  assert.deepEqual(view.failures, [firstFailure, view.current.failureId])
})

test('Error 以外の同期例外は元値を cause に保存した Error として扱う', async (t) => {
  const view = mountExecution(t)
  const cause = '通信エラー'
  await view.render({
    execute() {
      throw cause
    },
  })

  assertFlags(view.current, { isPending: false, isSuccess: false, isError: true })
  assert.ok(view.current.error instanceof Error)
  assert.equal(view.current.error.cause, cause)
})

test('同じ Query を再利用しても古い成功・失敗・操作は新しい取得に影響しない', async (t) => {
  const view = mountExecution(t)
  const first = controlledQuery()
  const second = controlledQuery()

  await view.render(first.query)
  await act(async () => first.calls[0].resolve([]))
  const firstScope = view.current.scopeId
  const previousRefresh = view.current.refresh
  await act(async () => {
    assert.equal(previousRefresh(), true)
  })

  await view.render(second.query)
  const secondScope = view.current.scopeId
  assert.notEqual(secondScope, firstScope)
  assert.equal(view.current.outcomeId, undefined)
  assert.equal(first.calls[1].signal.aborted, true)
  assertFlags(view.current, { isPending: true, isSuccess: false, isError: false })
  assert.equal(view.current.data, undefined)

  await view.render(first.query)
  assert.notEqual(view.current.scopeId, firstScope)
  assert.notEqual(view.current.scopeId, secondScope)
  assert.equal(view.current.outcomeId, undefined)
  assert.equal(second.calls[0].signal.aborted, true)
  assert.equal(first.calls[2].signal.aborted, false)
  await act(async () => {
    first.calls[1].resolve([{ id: 'stale' }])
    second.calls[0].reject(new Error('古いエラー'))
  })
  assertFlags(view.current, { isPending: true, isSuccess: false, isError: false })
  assert.equal(view.current.data, undefined)
  assert.deepEqual(view.failures, [])
  assert.equal(view.current.outcomeId, undefined)

  const plans = [{ id: 'current' }]
  await act(async () => first.calls[2].resolve(plans))
  assert.equal(view.current.data, plans)
  assert.equal(previousRefresh(), false)
  assert.equal(first.calls.length, 3)
})

test('アンマウントは取得を中断し、後着した失敗を通知しない', async (t) => {
  const view = mountExecution(t)
  const { query, calls } = controlledQuery()

  await view.render(query)
  await view.unmount()
  assert.equal(calls[0].signal.aborted, true)
  await act(async () => calls[0].reject(new Error('中断された取得')))
  assert.deepEqual(view.failures, [])
})

test('同一 Data 参照・同一時刻・Pending commit 省略でも新しい成功 Outcome を識別する', async t => {
  const view = mountExecution(t)
  const data = []
  t.mock.method(Date, 'now', () => 123456789)
  await view.render({ execute: () => Promise.resolve(data) })
  const first = view.current
  const count = view.commits.length
  await act(async () => {
    assert.equal(first.refresh(), true)
    await setImmediate()
  })

  assert.deepEqual(view.commits.slice(count).map(state => state.isPending), [false])
  assert.equal(view.current.scopeId, first.scopeId)
  assert.equal(view.current.data, data)
  assert.equal(view.current.completedAt, first.completedAt)
  assert.notEqual(view.current.outcomeId, first.outcomeId)
  assert.equal(view.current.failureId, undefined)
})

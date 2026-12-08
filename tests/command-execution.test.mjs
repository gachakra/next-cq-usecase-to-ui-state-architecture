import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'
import { act, createElement, StrictMode, Suspense, startTransition, useLayoutEffect } from 'react'

const sourceRoot = new URL('../src/', import.meta.url)
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href)) {
      const base = specifier.startsWith('@/')
          ? new URL(specifier.slice(2), sourceRoot)
          : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : undefined
      if (base) {
        const target = new URL(base.href + '.ts')
        if (existsSync(target)) {
          return nextResolve(target.href, context)
        }
      }
    }
    return nextResolve(specifier, context)
  },
})

const { useCommandExecution } = await import('../src/framework/cq-execution/command/useCommandExecution.ts')
const { useCommandExecutionWatcher } = await import('../src/framework/cq-execution/command/useCommandExecutionWatcher.ts')
const { CommandExecutionCompletionType: Completion } = await import('../src/framework/cq-execution/command/CommandExecutionCompletion.ts')
const { ExecutionStatus } = await import('../src/framework/cq-execution/shared/ExecutionStatus.ts')
const { UiError } = await import('../src/framework/error/UiError.ts')
resolver.deregister()

const window = new Window()
globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
after(() => window.happyDOM.close())

function controlledCommand() {
  const calls = []
  const useCase = {
    execute(...inputs) {
      const deferred = Promise.withResolvers()
      calls.push({ inputs, ...deferred })
      return deferred.promise
    },
  }
  return { useCase, calls }
}

function mountExecution(t) {
  const root = createRoot(window.document.createElement('div'))
  const commits = []
  let unmounted = false

  function Watcher({ command, options }) {
    useCommandExecutionWatcher(command, options)
    return null
  }

  function Probe({ useCase, watchers, suspend }) {
    const command = useCommandExecution(useCase)
    useLayoutEffect(() => {
      commits.push(command)
    }, [command])
    suspend?.(command)
    return watchers.map((options, index) => createElement(Watcher, { key: index, command, options }))
  }

  async function render(useCase, watchers = [], suspend) {
    await act(async () => {
      root.render(createElement(StrictMode, null,
          createElement(Suspense, { fallback: null }, createElement(Probe, { useCase, watchers, suspend }))))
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
    get current() { return commits.at(-1) },
    commits,
    render,
    unmount,
  }
}

function assertState(command, status, pendingCount, data, error) {
  assert.equal(command.status, status)
  assert.equal(command.pendingCount, pendingCount)
  assert.equal(command.data, data)
  assert.equal(command.error, error)
  assert.equal(command.isPending, pendingCount > 0)
  assert.equal(command.isPending, status === ExecutionStatus.Pending)
  assert.equal(command.isIdle, status === ExecutionStatus.Idle)
  assert.equal(command.isSuccess, status === ExecutionStatus.Success)
  assert.equal(command.isError, status === ExecutionStatus.Error)
}

test('Idle、成功、void 成功、Error identity、非 Error cause、開始時の結果保持、clear', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const success = []
  const failure = []
  await view.render(useCase, [{ onSuccess: value => { success.push(value) }, onFailure: error => { failure.push(error) } }])
  assertState(view.current, ExecutionStatus.Idle, 0, undefined, undefined)
  let first
  await act(async () => { first = view.current.execute('one', 2) })
  assert.deepEqual(calls[0].inputs, ['one', 2])
  assertState(view.current, ExecutionStatus.Pending, 1, undefined, undefined)
  const value = { id: 1 }
  await act(async () => calls[0].resolve(value))
  assert.deepEqual(await first, { type: Completion.Success, data: value })
  assertState(view.current, ExecutionStatus.Success, 0, value, undefined)
  assert.deepEqual(success, [value])

  let second
  await act(async () => { second = view.current.execute() })
  assertState(view.current, ExecutionStatus.Pending, 1, value, undefined)
  await act(async () => calls[1].resolve(undefined))
  assert.deepEqual(await second, { type: Completion.Success, data: undefined })
  assertState(view.current, ExecutionStatus.Success, 0, undefined, undefined)
  assert.deepEqual(success, [value, undefined])

  const error = new Error('private diagnostic')
  let third
  await act(async () => { third = view.current.execute() })
  await act(async () => calls[2].reject(error))
  assert.equal((await third).error, error)
  assertState(view.current, ExecutionStatus.Error, 0, undefined, error)
  assert.ok(failure[0] instanceof UiError)
  assert.equal(failure[0].cause, error)
  assert.notEqual(failure[0].userMessage, error.message)

  const cause = { detail: 'non-error' }
  let fourth
  await act(async () => { fourth = view.current.execute() })
  assertState(view.current, ExecutionStatus.Pending, 1, undefined, error)
  await act(async () => calls[3].reject(cause))
  const wrapped = (await fourth).error
  assert.ok(wrapped instanceof Error)
  assert.equal(wrapped.cause, cause)
  assertState(view.current, ExecutionStatus.Error, 0, undefined, wrapped)
  await act(async () => view.current.clear())
  assertState(view.current, ExecutionStatus.Idle, 0, undefined, undefined)
})

test('逆順完了と aggregate pending、clear は進行中の Invocation を取り消さない', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const seen = []
  await view.render(useCase)
  const unsubscribe = view.current.subscribeCompletion(result => { seen.push(result) })
  t.after(unsubscribe)
  let a, b, c
  await act(async () => {
    a = view.current.execute('A')
    b = view.current.execute('B')
    c = view.current.execute('C')
  })
  assertState(view.current, ExecutionStatus.Pending, 3, undefined, undefined)
  await act(async () => calls[1].resolve('B'))
  assertState(view.current, ExecutionStatus.Pending, 2, 'B', undefined)
  await act(async () => view.current.clear())
  assertState(view.current, ExecutionStatus.Pending, 2, undefined, undefined)
  const error = new Error('C failed')
  await act(async () => calls[2].reject(error))
  assertState(view.current, ExecutionStatus.Pending, 1, undefined, error)
  await act(async () => calls[0].resolve('A'))
  assertState(view.current, ExecutionStatus.Success, 0, 'A', undefined)
  assert.deepEqual(seen, [await b, await c, await a])
  assert.equal(seen[1].error, error)
})

test('同一値 / Error を同一 batch で完了しても有効な複数 Watcher に個別通知する', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const a = [], b = []
  const options = target => ({
    onSuccess: value => { target.push(value) },
    onFailure: error => { target.push(error.cause) },
  })
  await view.render(useCase, [options(a), options(b)])
  const value = { id: 'same' }
  const error = new Error('same')
  let results
  await act(async () => {
    results = Array.from({ length: 4 }, () => view.current.execute())
  })
  const before = view.commits.length
  await act(async () => {
    calls[0].resolve(value)
    calls[1].resolve(value)
    calls[2].reject(error)
    calls[3].reject(error)
    await Promise.all(results)
  })
  assert.deepEqual(a, [value, value, error, error])
  assert.deepEqual(b, a)
  assert.ok(view.commits.length - before < 4)
  const outcomes = await Promise.all(results)
  assert.notEqual(outcomes[0], outcomes[1])
  assert.notEqual(outcomes[2], outcomes[3])
  assertState(view.current, ExecutionStatus.Error, 0, undefined, error)
})

test('購読の安定 Identity、最新 Callback、過去 completion の replay なし、解除後の通知なし', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const seen = []
  await view.render(useCase)
  const subscription = view.current.subscribeCompletion
  let first
  await act(async () => { first = view.current.execute() })
  await act(async () => calls[0].resolve('old'))
  await first
  await view.render(useCase, [{ onSuccess: data => { seen.push(['old closure', data]) } }])
  assert.deepEqual(seen, [])
  let second
  await act(async () => { second = view.current.execute() })
  await view.render(useCase, [{ onSuccess: data => { seen.push(['new closure', data]) } }])
  assert.equal(view.current.subscribeCompletion, subscription)
  await act(async () => calls[1].resolve('new'))
  await second
  assert.deepEqual(seen, [['new closure', 'new']])
  let third
  await act(async () => { third = view.current.execute() })
  await view.render(useCase)
  await act(async () => calls[2].resolve('removed'))
  await third
  assert.deepEqual(seen, [['new closure', 'new']])
})

test('Unmount は送信済み Operation を取り消さず、Watcher の Reaction だけ解除する', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const seen = []
  await view.render(useCase, [{ onSuccess: value => { seen.push(value) } }])
  let result
  await act(async () => { result = view.current.execute() })
  await view.unmount()
  await act(async () => calls[0].resolve('finished'))
  assert.deepEqual(await result, { type: Completion.Success, data: 'finished' })
  assert.deepEqual(seen, [])
})

test('UseCase が変わっても同一 mount の進行中 Invocation と集約を保持する', async t => {
  const view = mountExecution(t)
  const first = controlledCommand()
  const second = controlledCommand()
  const seen = []
  await view.render(first.useCase, [{ onSuccess: value => { seen.push(value) } }])
  let a, b
  await act(async () => { a = view.current.execute('old') })
  await view.render(second.useCase, [{ onSuccess: value => { seen.push(value) } }])
  await act(async () => { b = view.current.execute('new') })
  assertState(view.current, ExecutionStatus.Pending, 2, undefined, undefined)
  await act(async () => second.calls[0].resolve('B'))
  await act(async () => first.calls[0].resolve('A'))
  assert.deepEqual(seen, ['B', 'A'])
  assert.deepEqual(await a, { type: Completion.Success, data: 'A' })
  assert.deepEqual(await b, { type: Completion.Success, data: 'B' })
  assertState(view.current, ExecutionStatus.Success, 0, 'A', undefined)
})

test('同期 throw、Watcher 再入、他 subscriber の通知順と Operation result を分離する', async t => {
  const view = mountExecution(t)
  const error = new Error('sync throw')
  const useCase = {
    execute(input) {
      if (input === 'B') {
        throw error
      }
      return Promise.resolve(input)
    },
  }
  const seen = []
  let nested
  await view.render(useCase, [{
    onSuccess: value => {
      seen.push(['a', value])
      nested = view.current.execute('B')
    },
    onFailure: failure => { seen.push(['a', failure.cause]) },
  }, {
    onSuccess: value => { seen.push(['b', value]) },
    onFailure: failure => { seen.push(['b', failure.cause]) },
  }])
  let first
  await act(async () => {
    first = await view.current.execute('A')
    await nested
  })
  assert.deepEqual(first, { type: Completion.Success, data: 'A' })
  assert.deepEqual(await nested, { type: Completion.Failure, error })
  assert.deepEqual(seen, [['a', 'A'], ['b', 'A'], ['a', error], ['b', error]])
  assertState(view.current, ExecutionStatus.Error, 0, undefined, error)
})

test('同期・非同期 Reaction failure は Application failure にせず、他購読を妨げない', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const syncError = new Error('sync reaction')
  const asyncError = new Error('async reaction')
  const seen = []
  const diagnosticsSeen = []
  const diagnostics = t.mock.method(console, 'error', (...args) => { diagnosticsSeen.push(args) })
  const reaction = Promise.withResolvers()
  await view.render(useCase, [
    { onSuccess: () => { throw syncError } },
    { onSuccess: () => reaction.promise },
    { onSuccess: data => { seen.push(data) } },
  ])
  let execution
  await act(async () => { execution = view.current.execute() })
  await act(async () => calls[0].resolve('success'))
  assert.deepEqual(await execution, { type: Completion.Success, data: 'success' })
  assertState(view.current, ExecutionStatus.Success, 0, 'success', undefined)
  assert.deepEqual(seen, ['success'])
  await act(async () => reaction.reject(asyncError))
  assert.equal(diagnostics.mock.callCount(), 2)
  assert.deepEqual(diagnosticsSeen.map(args => args[1]), [syncError, asyncError])
  assertState(view.current, ExecutionStatus.Success, 0, 'success', undefined)
})

test('同じ callback の登録は独立し、通知途中の解除・追加は現在の fan-out に従う', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  await view.render(useCase)
  const seen = []
  const subscribe = view.current.subscribeCompletion
  const listener = result => { seen.push(result.data) }
  let removeSecond
  let added
  const removeFirst = subscribe(result => {
    removeSecond()
    if (!added) {
      added = subscribe(listener)
    }
    seen.push('first:' + result.data)
  })
  removeSecond = subscribe(listener)
  const removeThird = subscribe(listener)
  t.after(() => { removeFirst(); removeSecond(); removeThird(); added?.() })
  let a, b
  await act(async () => { a = view.current.execute() })
  await act(async () => calls[0].resolve('A'))
  await a
  assert.deepEqual(seen, ['first:A', 'A'])
  await act(async () => { b = view.current.execute() })
  await act(async () => calls[1].resolve('B'))
  await b
  assert.deepEqual(seen, ['first:A', 'A', 'first:B', 'B', 'B'])
})

test('Transition 内の開始更新が未 commit でも別 Invocation の pending を誤って減らさない', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const gate = Promise.withResolvers()
  let attempted = false
  let blocked = true
  await view.render(useCase, [], command => {
    if (blocked && command.pendingCount === 2) {
      attempted = true
      throw gate.promise
    }
  })

  let a, b
  try {
    await act(async () => { a = view.current.execute('A') })
    assertState(view.current, ExecutionStatus.Pending, 1, undefined, undefined)
    await act(async () => {
      startTransition(() => { b = view.current.execute('B') })
    })
    assert.equal(attempted, true)
    assert.equal(view.current.pendingCount, 1)

    const before = view.commits.length
    await act(async () => calls[1].resolve('B'))
    assert.deepEqual(await b, { type: Completion.Success, data: 'B' })
    assertState(view.current, ExecutionStatus.Pending, 1, 'B', undefined)
    assert.ok(view.commits.slice(before).every(command => command.pendingCount === 1))

    await act(async () => calls[0].resolve('A'))
    assert.deepEqual(await a, { type: Completion.Success, data: 'A' })
    assertState(view.current, ExecutionStatus.Success, 0, 'A', undefined)
  }
  finally {
    blocked = false
    await act(async () => gate.resolve())
  }
})

test('既に settlement した Promise と後発の同期 throw の通知順を維持する', async t => {
  const view = mountExecution(t)
  const first = Promise.withResolvers()
  const error = new Error('second')
  const seen = []
  await view.render({
    execute(input) {
      if (input === 'second') {
        throw error
      }
      return first.promise
    },
  }, [{
    onSuccess: value => { seen.push(value) },
    onFailure: failure => { seen.push(failure.cause) },
  }])

  await act(async () => {
    const a = view.current.execute('first')
    first.resolve('first')
    const b = view.current.execute('second')
    await Promise.all([a, b])
  })
  assert.deepEqual(seen, ['first', error])
  assertState(view.current, ExecutionStatus.Error, 0, undefined, error)
})

test('低優先度の B が未完了でも A の完了で Success が commit され得る（React State の制約）', async t => {
  const view = mountExecution(t)
  const { useCase, calls } = controlledCommand()
  const gate = Promise.withResolvers()
  const attempted = []
  const seen = []
  let blocked = true
  await view.render(useCase, [{ onSuccess: value => { seen.push(value) } }], command => {
    // B の開始更新を含む render を、A の完了後の rebase も含めて保留する。
    if (blocked && (command.pendingCount === 2
        || (command.pendingCount === 1 && command.data === 'A'))) {
      attempted.push([command.pendingCount, command.data])
      throw gate.promise
    }
  })

  let a, b
  let bCompleted = false
  try {
    await act(async () => { a = view.current.execute('A') })
    await act(async () => {
      startTransition(() => {
        b = view.current.execute('B')
        void b.then(() => { bCompleted = true })
      })
    })
    assert.deepEqual(calls.map(call => call.inputs), [['A'], ['B']])
    assert.ok(attempted.some(([count, data]) => count === 2 && data === undefined))
    assertState(view.current, ExecutionStatus.Pending, 1, undefined, undefined)

    const before = view.commits.length
    await act(async () => calls[0].resolve('A'))
    assert.deepEqual(await a, { type: Completion.Success, data: 'A' })
    assert.ok(attempted.some(([count, data]) => count === 1 && data === 'A'))
    assert.equal(bCompleted, false)
    assertState(view.current, ExecutionStatus.Success, 0, 'A', undefined)
    assert.ok(view.commits.slice(before).some(command =>
      command.status === ExecutionStatus.Success && command.pendingCount === 0))
    assert.deepEqual(seen, ['A'])

    blocked = false
    await act(async () => gate.resolve())
    assertState(view.current, ExecutionStatus.Pending, 1, 'A', undefined)
    assert.equal(bCompleted, false)
    assert.deepEqual(seen, ['A'])

    await act(async () => calls[1].resolve('B'))
    assert.deepEqual(await b, { type: Completion.Success, data: 'B' })
    assertState(view.current, ExecutionStatus.Success, 0, 'B', undefined)
    assert.deepEqual(seen, ['A', 'B'])
  }
  finally {
    blocked = false
    await act(async () => gate.resolve())
  }
})

test('Suspense の非表示期間は Watcher の購読だけ解除し、再表示で replay せず購読を再開する', async t => {
  const container = window.document.createElement('div')
  const root = createRoot(container)
  const { useCase, calls } = controlledCommand()
  const gate = Promise.withResolvers()
  const hiddenSeen = []
  const visibleSeen = []
  const lifecycle = []
  const committed = []
  let renderAttempts = 0
  let blocked = false

  function SuspendedWatcher({ command, hide }) {
    useCommandExecutionWatcher(command, {
      onSuccess: value => { hiddenSeen.push(value) },
      onFailure: error => { hiddenSeen.push(error.cause) },
    })
    useLayoutEffect(() => {
      lifecycle.push('setup')
      return () => { lifecycle.push('cleanup') }
    }, [])
    if (hide && blocked) {
      renderAttempts++
      throw gate.promise
    }
    return createElement('span', { id: 'watcher-content' }, 'visible')
  }

  function Probe({ hide }) {
    const command = useCommandExecution(useCase)
    useCommandExecutionWatcher(command, {
      onSuccess: value => { visibleSeen.push(value) },
      onFailure: error => { visibleSeen.push(error.cause) },
    })
    useLayoutEffect(() => {
      committed.push(command)
    }, [command])
    return createElement(Suspense, {
      fallback: createElement('span', { id: 'watcher-fallback' }, 'hidden'),
    }, createElement(SuspendedWatcher, { command, hide }))
  }

  async function render(hide) {
    await act(async () => {
      root.render(createElement(StrictMode, null, createElement(Probe, { hide })))
    })
  }

  t.after(async () => {
    blocked = false
    await act(async () => {
      gate.resolve()
      root.unmount()
    })
  })

  await render(false)
  const source = committed.at(-1).subscribeCompletion
  assert.equal(lifecycle.at(-1), 'setup')
  const initialLifecycleCount = lifecycle.length

  let first
  await act(async () => { first = committed.at(-1).execute('visible') })
  await act(async () => calls[0].resolve('visible'))
  assert.deepEqual(await first, { type: Completion.Success, data: 'visible' })
  assert.deepEqual(hiddenSeen, ['visible'])
  assert.deepEqual(visibleSeen, ['visible'])

  let a, b
  await act(async () => {
    a = committed.at(-1).execute('hidden-success')
    b = committed.at(-1).execute('hidden-failure')
  })
  blocked = true
  await render(true)
  assert.ok(renderAttempts > 0)
  assert.ok(container.querySelector('#watcher-fallback'))
  assert.deepEqual(lifecycle.slice(initialLifecycleCount), ['cleanup'])

  const failure = new Error('hidden failure')
  await act(async () => {
    calls[1].resolve('hidden-success')
    calls[2].reject(failure)
    await Promise.all([a, b])
  })
  assert.deepEqual(await a, { type: Completion.Success, data: 'hidden-success' })
  assert.deepEqual(await b, { type: Completion.Failure, error: failure })
  assertState(committed.at(-1), ExecutionStatus.Error, 0, undefined, failure)
  assert.equal(committed.at(-1).subscribeCompletion, source)
  assert.deepEqual(hiddenSeen, ['visible'])
  assert.deepEqual(visibleSeen, ['visible', 'hidden-success', failure])
  assert.ok(container.querySelector('#watcher-fallback'))

  blocked = false
  await act(async () => gate.resolve())
  assert.equal(container.querySelector('#watcher-fallback'), null)
  assert.ok(container.querySelector('#watcher-content'))
  assert.equal(lifecycle.at(-1), 'setup')
  assert.equal(committed.at(-1).subscribeCompletion, source)
  assert.deepEqual(hiddenSeen, ['visible'])

  let last
  await act(async () => { last = committed.at(-1).execute('revealed') })
  await act(async () => calls[3].resolve('revealed'))
  assert.deepEqual(await last, { type: Completion.Success, data: 'revealed' })
  assert.deepEqual(hiddenSeen, ['visible', 'revealed'])
  assert.deepEqual(visibleSeen, ['visible', 'hidden-success', failure, 'revealed'])
})

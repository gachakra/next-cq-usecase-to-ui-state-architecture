'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { QueryExecution } from './QueryExecution'
import type { QueryUseCase } from '../usecases/QueryUseCase'

type QueryOutcome<Data> =
    | { kind: 'success'; id: symbol; data: Data; completedAt: number }
    | { kind: 'error'; id: symbol; error: Error }

type QueryScope<Data> = { id: symbol; query: QueryUseCase<Data> }

type QuerySnapshot<Data> = { scope: QueryScope<Data> } & (
    | { pending: true; outcome?: QueryOutcome<Data> }
    | { pending: false; outcome: QueryOutcome<Data> }
)

type RunningQuery<Data> = {
  scope: QueryScope<Data>
  request: AbortController | null
}

function initialQuerySnapshot<Data>(query: QueryUseCase<Data>): QuerySnapshot<Data> {
  return { scope: { id: Symbol(), query }, pending: true }
}

/**
 * 画面ごとに Query の実行と取得状態を所有する。取得元が変わると新しい初回取得になる。
 */
export function useQueryExecution<Data>(query: QueryUseCase<Data>): QueryExecution<Data> {

  const runningQuery = useRef<RunningQuery<Data> | null>(null)
  const [snapshot, setSnapshot] = useState(() => initialQuerySnapshot(query))
  const { scope, outcome } = snapshot

  // 同じ Query が後で使われても、取得元を切り替えるたびに別の scope を持つ。
  if (scope.query !== query) {
    setSnapshot(initialQuerySnapshot(query))
  }

  const start = useCallback((running: RunningQuery<Data>) => {
    if (runningQuery.current !== running || running.request !== null) {
      return false
    }

    const request = new AbortController()
    running.request = request

    async function complete() {
      // Strict Mode のクリーンアップが先に実行された場合は、取得元を呼び出さない。
      await Promise.resolve()
      if (runningQuery.current !== running) {
        return
      }

      setSnapshot((current) => current.scope === running.scope && !current.pending
          ? { ...current, pending: true }
          : current)

      let outcome: QueryOutcome<Data>
      try {
        const data = await running.scope.query.execute({ signal: request.signal })
        outcome = { kind: 'success', id: Symbol(), data, completedAt: Date.now() }
      }
      catch (caught) {
        const error = caught instanceof Error ? caught : new Error('クエリの実行に失敗しました。', { cause: caught })
        outcome = { kind: 'error', id: Symbol(), error }
      }

      if (runningQuery.current !== running || running.request !== request) {
        return
      }
      running.request = null
      setSnapshot((current) => current.scope === running.scope
          ? { scope: running.scope, pending: false, outcome }
          : current)
    }

    void complete()
    return true
  }, [])

  useEffect(() => {
    const running: RunningQuery<Data> = { scope, request: null }
    runningQuery.current = running
    start(running)

    return () => {
      runningQuery.current = null
      running.request?.abort()
    }
  }, [scope, start])

  function refresh() {
    const running = runningQuery.current
    return !snapshot.pending && running?.scope === scope && start(running)
  }

  const isSuccess = !snapshot.pending && outcome?.kind === 'success'
  const isError = !snapshot.pending && outcome?.kind === 'error'

  return {
    scopeId:     scope.id,
    outcomeId:   outcome?.id,
    data:        outcome?.kind === 'success' ? outcome.data : undefined,
    error:       outcome?.kind === 'error' ? outcome.error : undefined,
    isPending:   snapshot.pending,
    isSuccess,
    isError,
    completedAt: outcome?.kind === 'success' ? outcome.completedAt : undefined,
    failureId:   isError ? outcome.id : undefined,
    refresh,
  }
}

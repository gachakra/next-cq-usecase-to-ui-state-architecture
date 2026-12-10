'use client'

import { useEffect, useEffectEvent, useRef } from 'react'
import { UiError } from '@/framework/error/UiError'
import type { QueryExecution } from './QueryExecution'

export interface QueryWatcherOptions<Data> {
  readonly onDataUpdated?: (data: Data) => void | Promise<void>
  readonly onFailure?: (error: UiError) => void | Promise<void>
}

/**
 * Commit された Query State を独立した Draft への同期や命令的 UI Reaction に接続する。
 * Invocation の Completion 通知ではない。SSR / 未 commit の Render は観測しない。
 *
 * Data は Object.is で比較し、undefined は利用不可として観測を reset する。
 * null は正当な Data。保持 Data や同一参照の再取得では再通知しない。
 * Scope 切替は現行 Execution が commit する初期 undefined を経由する。
 * Failure は受理された failureId で識別し、Pending 中の retained Error は通知しない。
 *
 * Callback の登録がなければ消費せず、登録時に現在の未通知の観測を届ける。
 * Callback の差替え・再登録だけでは消費済みの観測を replay しない。
 * Effect の再 setup では ref を維持し、実 remount は新しい観測を開始する。
 * Suspense 等の非表示期間に全更新を観測する保証はない。Passive Effect が
 * 実行された committed State のみを扱い、非表示を判定する API ではない。
 *
 * Reaction の例外は診断し、Query の結果・Error を変更しない。
 * UI の宣言的表示には Execution 自体を使い、同期先の編集保護は caller が所有する。
 */
export function useQueryWatcher<Data>(
    query: QueryExecution<Data>,
    options: QueryWatcherOptions<Data>,
): void {

  const observedData = useRef<{
    data: Data | undefined
    delivered: boolean
  }>({ data: undefined, delivered: false })
  const deliveredFailureId = useRef<symbol | undefined>(undefined)

  const hasDataCallback = options.onDataUpdated !== undefined
  const hasFailureCallback = options.onFailure !== undefined

  const notifyDataUpdated = useEffectEvent((data: Data) => {
    return options.onDataUpdated?.(data)
  })
  const notifyFailure = useEffectEvent((error: Error) => {
    return options.onFailure?.(UiError.from(error))
  })

  const { data, error, failureId } = query

  useEffect(function observeData() {
    if (!Object.is(observedData.current.data, data)) {
      observedData.current = { data, delivered: false }
    }
    if (data === undefined || !hasDataCallback || observedData.current.delivered) {
      return
    }

    observedData.current.delivered = true
    try {
      void Promise.resolve(notifyDataUpdated(data)).catch(reportReactionFailure)
    }
    catch (error) {
      reportReactionFailure(error)
    }
  }, [data, hasDataCallback])

  useEffect(function observeFailure() {
    if (failureId === undefined
        || error === undefined
        || !hasFailureCallback
        || deliveredFailureId.current === failureId) {
      return
    }

    deliveredFailureId.current = failureId
    try {
      void Promise.resolve(notifyFailure(error)).catch(reportReactionFailure)
    }
    catch (error) {
      reportReactionFailure(error)
    }
  }, [failureId, error, hasFailureCallback])
}

/** Reaction 自身の失敗を診断する。取得結果を変更したり再取得したりしない。 */
function reportReactionFailure(error: unknown): void {
  console.error('Query watcher reaction failed.', error)
}

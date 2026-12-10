'use client'

import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { QueryExecution } from '@/framework/cq-execution/query/QueryExecution'
import { focusAndReveal } from './focusAndReveal'

/**
 * Retry / Refresh の起点にあった Focus が Loading で失われた場合に限り、
 * 取得状態の確定後に caller が選んだ Control へ復帰する。
 * 実行可否・取得処理・成否に応じた移動先は caller / Execution が所有する。
 * 保存するのは受理された操作の Focus intent だけで、取得 State は複製しない。
 * Pointer / Keyboard を区別せず、元の Control に Focus があったかを基準にする。
 */
export function useQueryRefreshFocus(
    query: Pick<QueryExecution<unknown>, 'isPending' | 'isSuccess' | 'refresh'>,
    trigger: RefObject<HTMLElement | null>,
    resolveTarget: (isSuccess: boolean) => HTMLElement | null | undefined,
): () => boolean {

  const restoreFocus = useRef(false)
  const resolveFocusTarget = useEffectEvent(resolveTarget)
  const { isPending, isSuccess } = query

  useLayoutEffect(function restoreFocusAfterRefresh() {
    if (isPending || !restoreFocus.current) {
      return
    }

    restoreFocus.current = false
    // 取得中に Header などへ移した Focus は維持する。
    if (document.activeElement === document.body) {
      focusAndReveal(resolveFocusTarget(isSuccess))
    }
  }, [isPending, isSuccess])

  return function refreshWithFocus(): boolean {
    const hadFocus = document.activeElement === trigger.current
    if (!query.refresh()) {
      return false
    }

    restoreFocus.current = hadFocus
    return true
  }
}

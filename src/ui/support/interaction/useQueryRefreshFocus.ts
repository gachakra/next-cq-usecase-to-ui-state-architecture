'use client'

import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { QueryExecution } from '@/framework/cq-execution/query/QueryExecution'
import { focusAndReveal } from './focusAndReveal'

type RefreshFocusIntent = {
  scopeId: symbol
  outcomeId: symbol | undefined
}

/**
 * Retry / Refresh の起点にあった Focus が Loading で失われた場合に限り、
 * 取得状態の確定後に caller が選んだ Control へ復帰する。
 * 実行可否・取得処理・成否に応じた移動先は caller / Execution が所有する。
 * 保存するのは受理された操作の Focus intent だけで、取得 State は複製しない。
 * Pointer / Keyboard を区別せず、元の Control に Focus があったかを基準にする。
 * 受理時の Scope / Outcome と commit された状態を比較する。別 Scope の intent は破棄し、
 * 同一 Scope の新 Outcome が操作可能になった時だけ一度消費する。
 * 現在の committed UI Event から呼ぶ single-flight の補助であり、任意の古い closure や
 * 複数の Caller が介在する場合の invocation-specific completion を保証しない。
 */
export function useQueryRefreshFocus(
    query: Pick<QueryExecution<unknown>, 'scopeId' | 'outcomeId' | 'isPending' | 'isSuccess' | 'refresh'>,
    trigger: RefObject<HTMLElement | null>,
    resolveTarget: (isSuccess: boolean) => HTMLElement | null | undefined,
): () => boolean {

  const focusIntent = useRef<RefreshFocusIntent | undefined>(undefined)
  const resolveFocusTarget = useEffectEvent(resolveTarget)
  const { scopeId, outcomeId, isPending, isSuccess } = query

  useLayoutEffect(function restoreFocusAfterRefresh() {
    const intent = focusIntent.current
    if (!intent) {
      return
    }
    if (intent.scopeId !== scopeId) {
      focusIntent.current = undefined
      return
    }
    if (isPending || outcomeId === undefined || outcomeId === intent.outcomeId) {
      return
    }

    focusIntent.current = undefined
    // 取得中に Header などへ移した Focus は維持する。
    if (document.activeElement === document.body) {
      focusAndReveal(resolveFocusTarget(isSuccess))
    }
  }, [scopeId, outcomeId, isPending, isSuccess])

  return function refreshWithFocus(): boolean {
    const hadFocus = document.activeElement === trigger.current
    if (!query.refresh()) {
      return false
    }

    focusIntent.current = hadFocus ? { scopeId, outcomeId } : undefined
    return true
  }
}

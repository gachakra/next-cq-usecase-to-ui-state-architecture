'use client'

import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { QueryExecution } from '@/framework/cq-execution/query/QueryExecution'
import { focusAndReveal } from './focusAndReveal'

type RefreshFocusPolicy =
    | ((isSuccess: boolean) => HTMLElement | null | undefined)
    | { loadingStatus: RefObject<HTMLElement | null> }

type RefreshFocusIntent = {
  scopeId: symbol
  outcomeId: symbol | undefined
  origin: HTMLElement
  parkingAttempted: boolean
  parkedAt?: HTMLElement
}

/**
 * Retry / Refresh の起点にあった Focus が Loading で失われた場合に限り、
 * 取得状態の確定後に caller が選んだ Control へ復帰する。
 * 実行可否・取得処理・成否に応じた移動先は caller / Execution が所有する。
 * 保存するのは受理された操作の Focus intent だけで、取得 State は複製しない。
 * Pointer / Keyboard を区別せず、元の Control に Focus があったかを基準にする。
 * 受理時の Scope / Outcome と commit された状態を比較する。別 Scope の intent は破棄し、
 * 同一 Scope の新 Outcome が操作可能になった時だけ一度消費する。
 * policy に loadingStatus を渡す画面では Pending commit 時だけ起点から status へ退避し、
 * 解除時に status 内へ Focus が残り、起点が接続されたままなら scroll せず戻す。
 * この場合、別 Control や body へ移った Focus を取り戻さない。Pending が commit
 * されなければ退避は不要だが、新 Outcome で intent は消費する。
 * Scope が変わった場合は旧 status に残った Focus だけを解放し、新しい画面へ復帰させない。
 * 現在の committed UI Event から呼ぶ single-flight の補助であり、任意の古い closure や
 * 複数の Caller が介在する場合の invocation-specific completion を保証しない。
 */
export function useQueryRefreshFocus(
    query: Pick<QueryExecution<unknown>, 'scopeId' | 'outcomeId' | 'isPending' | 'isSuccess' | 'refresh'>,
    trigger: RefObject<HTMLElement | null>,
    policy: RefreshFocusPolicy,
): () => boolean {

  const focusIntent = useRef<RefreshFocusIntent | undefined>(undefined)
  const loadingStatus = typeof policy === 'function' ? undefined : policy.loadingStatus
  const resolveFocusTarget = useEffectEvent((isSuccess: boolean) =>
      typeof policy === 'function' ? policy(isSuccess) : undefined)
  const { scopeId, outcomeId, isPending, isSuccess } = query

  useLayoutEffect(function restoreFocusAfterRefresh() {
    const intent = focusIntent.current
    if (!intent) {
      return
    }
    if (intent.scopeId !== scopeId) {
      focusIntent.current = undefined
      if (intent.parkedAt && document.activeElement === intent.parkedAt) {
        intent.parkedAt.blur()
      }
      return
    }
    if (isPending) {
      if (loadingStatus && !intent.parkingAttempted) {
        intent.parkingAttempted = true
        const status = loadingStatus.current
        const active = document.activeElement
        if (status?.isConnected && (active === intent.origin || active === document.body)) {
          status.focus({ preventScroll: true })
          if (status.contains(document.activeElement)) {
            intent.parkedAt = status
          }
        }
      }
      return
    }
    if (outcomeId === undefined || outcomeId === intent.outcomeId) {
      return
    }

    focusIntent.current = undefined
    if (loadingStatus) {
      if (intent.parkedAt === loadingStatus.current
          && intent.parkedAt?.contains(document.activeElement)
          && intent.origin.isConnected
          && !intent.origin.closest('[inert], :disabled')) {
        intent.origin.focus({ preventScroll: true })
      }
      return
    }
    // 取得中に Header などへ移した Focus は維持する。
    if (document.activeElement === document.body) {
      focusAndReveal(resolveFocusTarget(isSuccess))
    }
  }, [scopeId, outcomeId, isPending, isSuccess, loadingStatus])

  return function refreshWithFocus(): boolean {
    const origin = trigger.current
    const hadFocus = origin !== null && document.activeElement === origin
    if (!query.refresh()) {
      return false
    }

    focusIntent.current = hadFocus && origin
        ? { scopeId, outcomeId, origin, parkingAttempted: false }
        : undefined
    return true
  }
}

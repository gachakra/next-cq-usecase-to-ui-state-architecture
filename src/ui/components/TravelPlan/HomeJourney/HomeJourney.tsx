'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { michiHeaderId } from '@/ui/layouts/MichiShell/michiHeaderId'
import { useQueryExecution } from '@/framework/query/useQueryExecution'
import { useTravelPlanListUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase'
import { LoadingContent, LoadingRegion } from '@/ui/parts/LoadingRegion/LoadingRegion'
import { notifyError } from '@/ui/support/feedback/notifyError'
import styles from './HomeJourney.module.css'
import { PlanCard } from '../PlanCard/PlanCard'
import { japanCalendarDate, selectHomeJourneyPlans } from './selectHomeJourneyPlans'

const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

export function HomeJourney() {
  const useCase = useTravelPlanListUseCase()
  const {
    data,
    error,
    isPending,
    isSuccess,
    isError,
    completedAt,
    failureId,
    refresh,
  } = useQueryExecution(useCase)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const allPlansRef = useRef<HTMLAnchorElement>(null)
  const restoreFocus = useRef(false)
  const noticeIdRef = useRef<ReturnType<typeof notifyError> | undefined>(undefined)
  const notifiedFailure = useRef<symbol | undefined>(undefined)
  const headingId = useId()

  useLayoutEffect(function restoreFocusAfterRetry() {
    if (isPending || !restoreFocus.current) {
      return
    }

    restoreFocus.current = false
    // 読込中にナビゲーションなどへ移したフォーカスは維持する。
    if (document.activeElement === document.body) {
      const focusTarget = isSuccess ? headingRef.current : retryRef.current
      focusTarget?.focus()
    }
  }, [isPending, isSuccess])

  useEffect(function notifyHomeQueryFailure() {
    if (failureId === undefined || notifiedFailure.current === failureId) {
      return
    }

    notifiedFailure.current = failureId
    noticeIdRef.current = notifyError(errorNotice, {
      activeNoticeId: noticeIdRef.current,
      restoreFocus: () => {
        // 遷移後の通知からは現在の画面にフォーカスを移さない。
        const heading = headingRef.current
        if (!heading?.isConnected || heading.getClientRects().length === 0) {
          return false
        }

        const action = retryRef.current ?? allPlansRef.current
        const focusTarget = action?.closest('[inert]') ? heading : action
        focusTarget?.focus()
        return document.activeElement === focusTarget
      },
    })
  }, [failureId])

  function retry() {
    const hadFocus = document.activeElement === retryRef.current
    if (isError && refresh()) {
      restoreFocus.current = hadFocus
    }
  }

  const showRetry = error !== undefined
  const noPlans = isSuccess && data?.length === 0
  const plans = isSuccess && data !== undefined && completedAt !== undefined
      ? selectHomeJourneyPlans(data, japanCalendarDate(new Date(completedAt)))
      : []

  let status = ''
  if (noPlans) {
    status = '旅行プランはまだありません。'
  }
  else if (isSuccess && plans.length === 0) {
    status = '旅行中またはこれから出発する旅行プランはありません。'
  }

  return (
      <LoadingRegion
          coverage="viewport"
          anchorId={michiHeaderId}
          isPending={isPending}
          label="旅行プランを読み込んでいます…"
      >
        <main className={styles.page}>
          <h1 className={styles.screenTitle}>ホーム</h1>
          <div className={styles.workspace}>
            <section className={styles.journey} aria-labelledby={headingId}>
              <h2 className={styles.heading} id={headingId} ref={headingRef} tabIndex={-1}>
                旅のつづき
              </h2>
              <div role="status">
                {status && <p className={styles.status}>{status}</p>}
                {plans.length > 0 && (
                    <span className={styles.screenTitle}>旅行プランを{plans.length}件表示しました。</span>
                )}
              </div>

              <LoadingContent isPending={isPending}>
                {showRetry && (
                    <div className={styles.error}>
                      {isError && <p role="alert">旅行プランの読み込みに失敗しました。</p>}
                      <button
                          className={styles.action}
                          ref={retryRef}
                          type="button"
                          aria-disabled={isPending}
                          onClick={retry}
                      >
                        再試行
                      </button>
                    </div>
                )}

                {noPlans && (
                    <Link className={styles.action} href="/travel-plans/new" prefetch={false}>
                      <span className={styles.createIcon} aria-hidden="true">+</span>
                      最初のプランを作成
                    </Link>
                )}

                {plans.length > 0 && (
                    <ul className={styles.cards} role="list" aria-label="旅行プランのプレビュー">
                      {plans.map((plan, index) => (
                          <PlanCard key={plan.id} plan={plan} eager={index === 0} heading="h3"/>
                      ))}
                    </ul>
                )}

                <Link className={`${styles.action} ${styles.allLink}`} href="/travel-plans" ref={allPlansRef}>
                  すべてのプランを見る
                </Link>
              </LoadingContent>
            </section>
          </div>
        </main>
      </LoadingRegion>
  )
}

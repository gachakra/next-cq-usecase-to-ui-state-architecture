'use client'

import Link from 'next/link'
import { useId, useLayoutEffect, useRef } from 'react'
import { headerId } from '@/ui/layouts/Shell/headerId'
import { useQueryExecution } from '@/framework/cq-execution/query/useQueryExecution'
import { useQueryWatcher } from '@/framework/cq-execution/query/useQueryWatcher'
import { useTravelPlanListUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase'
import { LoadingRegion } from '@/ui/parts/LoadingRegion/LoadingRegion'
import { LoadingLabel } from '@/ui/support/feedback/LoadingLabel'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import { notifyError } from '@/ui/support/feedback/notifyError'
import styles from './HomeJourney.module.css'
import { PlanCard } from '../PlanCard/PlanCard'
import { selectHomeJourneyPlans } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/selectors/selectHomeJourneyPlans'
import { DateTimes } from '@/support/DateTime/DateTimes'
import { TokyoYmdFormatter } from '@/ui/support/date/formatters/TokyoYmdFormatter'

const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

export function HomeJourney() {


  /* ===== Query Execution ===== */

  const planListUseCase = useTravelPlanListUseCase()
  const planListQuery = useQueryExecution(planListUseCase)


  /* ===== Local Retry Focus / Notification State ===== */

  const headingRef = useRef<HTMLHeadingElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const allPlansRef = useRef<HTMLAnchorElement>(null)
  const restoreFocus = useRef(false)
  const noticeIdRef = useRef<ReturnType<typeof notifyError> | undefined>(undefined)
  const headingId = useId()


  /* ===== Synchronization / Reactions ===== */

  useLayoutEffect(function restoreFocusAfterRetry() {
    if (planListQuery.isPending || !restoreFocus.current) {
      return
    }

    restoreFocus.current = false
    // 読込中にナビゲーションなどへ移したフォーカスは維持する。
    if (document.activeElement === document.body) {
      const focusTarget = planListQuery.isSuccess ? headingRef.current : retryRef.current
      focusAndReveal(focusTarget)
    }
  }, [planListQuery.isPending, planListQuery.isSuccess])

  useQueryWatcher(planListQuery, {
    onFailure() {
      noticeIdRef.current = notifyError(errorNotice, {
        activeNoticeId: noticeIdRef.current,
        restoreFocus: () => {
          // 遷移後の通知からは現在の画面にフォーカスを移さない。
          const heading = headingRef.current
          if (!heading?.isConnected || heading.getClientRects().length === 0) {
            return false
          }

          const action = retryRef.current ?? allPlansRef.current
          return focusAndReveal(action?.closest('[inert]') ? heading : action)
        },
      })
    },
  })


  /* ===== Actions ===== */

  function retry() {
    const hadFocus = document.activeElement === retryRef.current
    if (planListQuery.isError && planListQuery.refresh()) {
      restoreFocus.current = hadFocus
    }
  }


  /* ===== View Model / Derived State ===== */

  const showRetry = planListQuery.error !== undefined
  const noPlans = planListQuery.isSuccess && planListQuery.data?.length === 0
  const plans = planListQuery.isSuccess
      && planListQuery.data !== undefined
      && planListQuery.completedAt !== undefined
      ? selectHomeJourneyPlans(
          planListQuery.data,
          DateTimes.formatYmd(new Date(planListQuery.completedAt), TokyoYmdFormatter),
      )
      : []

  let status = ''
  if (noPlans) {
    status = '旅行プランはまだありません。'
  }
  else if (planListQuery.isSuccess && plans.length === 0) {
    status = '旅行中またはこれから出発する旅行プランはありません。'
  }

  const resultAnnouncement = plans.length > 0 ? `旅行プランを${plans.length}件表示しました。` : status


  /* ===== Render ===== */

  return (
      <main className={styles.page}>
        <h1 className={styles.screenTitle}>ホーム</h1>
        <div className={styles.workspace}>
          <section className={styles.journey} aria-labelledby={headingId}>
            <h2 className={styles.heading} id={headingId} ref={headingRef} tabIndex={-1}>
              旅のつづき
            </h2>
            <div className={styles.screenTitle} role="status">{resultAnnouncement}</div>
            <LoadingRegion
                anchorId={headerId}
                isPending={planListQuery.isPending}
                label={LoadingLabel.TravelPlanFetch}
            >
              {status && <p className={styles.status} aria-hidden="true">{status}</p>}

              {showRetry && (
                  <div className={styles.error}>
                    {planListQuery.isError && <p role="alert">旅行プランの読み込みに失敗しました。</p>}
                    <button
                        className={styles.action}
                        ref={retryRef}
                        type="button"
                        aria-disabled={planListQuery.isPending}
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
            </LoadingRegion>

            <Link className={`${styles.action} ${styles.allLink}`} href="/travel-plans" ref={allPlansRef}>
              すべてのプランを見る
            </Link>
          </section>
        </div>
      </main>
  )
}

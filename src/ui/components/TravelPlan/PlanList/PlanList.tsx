'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { headerId } from '@/ui/layouts/Shell/headerId'
import { useQueryExecution } from '@/framework/cq-execution/query/useQueryExecution'
import { useTravelPlanListUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase'
import { LoadingContent, LoadingRegion } from '@/ui/parts/LoadingRegion/LoadingRegion'
import { focusAndReveal } from '@/ui/support/feedback/focusAndReveal'
import { notifyError } from '@/ui/support/feedback/notifyError'
import { PlanCard } from '../PlanCard/PlanCard'
import styles from './PlanList.module.css'

const refreshLabel = '旅行プラン一覧を更新'
const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

export function PlanList() {


  /* ===== Query Execution ===== */

  const planListUseCase = useTravelPlanListUseCase()
  const planListQuery = useQueryExecution(planListUseCase)


  /* ===== Local Refresh Focus / Notification State ===== */

  const headingRef = useRef<HTMLHeadingElement>(null)
  const refreshRef = useRef<HTMLButtonElement>(null)
  const restoreFocusOnSuccess = useRef(false)
  const notifiedFailure = useRef<symbol | undefined>(undefined)


  /* ===== Synchronization / Reactions ===== */

  useLayoutEffect(function restoreFocusAfterRefresh() {
    if (planListQuery.isPending || !restoreFocusOnSuccess.current) {
      return
    }

    restoreFocusOnSuccess.current = false
    if (planListQuery.isSuccess && document.activeElement === document.body) {
      focusAndReveal(refreshRef.current)
    }
  }, [planListQuery.isPending, planListQuery.isSuccess])

  useEffect(function notifyPlanListQueryFailure() {
    if (planListQuery.failureId === undefined || notifiedFailure.current === planListQuery.failureId) {
      return
    }

    notifiedFailure.current = planListQuery.failureId
    notifyError(errorNotice, {
      closeOnClick: true,
      canFocusOnReveal: () => Boolean(headingRef.current?.getClientRects().length),
      restoreFocus: () => {
        const heading = headingRef.current
        if (!heading?.isConnected || heading.getClientRects().length === 0) {
          return false
        }

        const action = refreshRef.current
        return focusAndReveal(action?.closest('[inert]') ? heading : action)
      },
    })
  }, [planListQuery.failureId])


  /* ===== Actions ===== */

  function refresh() {
    const hadFocus = document.activeElement === refreshRef.current
    if (planListQuery.refresh()) {
      restoreFocusOnSuccess.current = hadFocus
    }
  }


  /* ===== View Model / Derived State ===== */

  const plans = planListQuery.data ?? []


  /* ===== Rendering ===== */

  return (
      <LoadingRegion
          coverage="viewport"
          anchorId={headerId}
          isPending={planListQuery.isPending}
          label="旅行プランを読み込んでいます…"
      >
        <main className={styles.page}>
          <section className={styles.workspace} aria-labelledby="list-title">
            <header className={styles.heading}>
              <div>
                <p className={styles.kicker}>YOUR JOURNEYS</p>
                <h1 id="list-title" ref={headingRef} tabIndex={-1}>旅行プラン一覧</h1>
              </div>
              <div className={styles.actions} inert={planListQuery.isPending}>
                <Link className={styles.createLink} href="/travel-plans/new" prefetch={false}>
                  <span className={styles.createIcon} aria-hidden="true">+</span>
                  新しいプランを作成
                </Link>
                <button
                    className={styles.refreshButton}
                    ref={refreshRef}
                    type="button"
                    aria-label={refreshLabel}
                    title={refreshLabel}
                    disabled={planListQuery.isPending}
                    onClick={refresh}
                >
                  <span className={styles.refreshIcon} aria-hidden="true"/>
                </button>
              </div>
            </header>

            <LoadingContent isPending={planListQuery.isPending}>
              {planListQuery.isError && (
                  <div className={styles.error} role="alert">
                    <span>旅行プランの読み込みに失敗しました。右上の更新ボタンから再試行できます。</span>
                  </div>
              )}

              {planListQuery.isSuccess && plans.length === 0 && (
                  <p className={styles.empty}>旅行プランはまだありません。最初の旅を作成してください。</p>
              )}

              {plans.length > 0 && (
                  <ul className={styles.cards} aria-label="旅行プラン" role="list">
                    {plans.map((plan, index) => (
                        <PlanCard key={plan.id} plan={plan} eager={index === 0} heading="h2"/>
                    ))}
                  </ul>
              )}
            </LoadingContent>
          </section>
        </main>
      </LoadingRegion>
  )
}

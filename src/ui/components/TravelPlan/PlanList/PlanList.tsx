'use client'

import Link from 'next/link'
import { RoutePath } from '@/ui/support/navigation/RoutePath'
import { useRef } from 'react'
import { headerId } from '@/ui/layouts/Shell/headerId'
import { useQueryExecution } from '@/framework/cq-execution/query/useQueryExecution'
import { useQueryWatcher } from '@/framework/cq-execution/query/useQueryWatcher'
import { useTravelPlanListUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase'
import { LoadingContent } from '@/ui/parts/Loading/Region/LoadingContent'
import { LoadingRegion } from '@/ui/parts/Loading/Region/LoadingRegion'
import { LoadingLabel } from '@/ui/support/feedback/LoadingLabel'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import { useQueryRefreshFocus } from '@/ui/support/interaction/useQueryRefreshFocus'
import { Toast } from '@/ui/support/feedback/Toast'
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


  /* ===== Synchronization / Reactions ===== */

  const refreshWithFocus = useQueryRefreshFocus(
      planListQuery,
      refreshRef,
      isSuccess => isSuccess ? refreshRef.current : undefined,
  )

  useQueryWatcher(planListQuery, {
    onFailure() {
      Toast.error(errorNotice, {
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
    },
  })


  /* ===== Actions ===== */

  function refresh() {
    refreshWithFocus()
  }


  /* ===== View Model / Derived State ===== */

  const plans = planListQuery.data ?? []


  /* ===== Render ===== */

  return (
      <LoadingRegion
          coverage="viewport"
          anchorId={headerId}
          isPending={planListQuery.isPending}
          label={LoadingLabel.TravelPlanFetch}
      >
        <main className={styles.page}>
          <section className={styles.workspace} aria-labelledby="list-title">
            <header className={styles.heading}>
              <div>
                <p className={styles.kicker}>YOUR JOURNEYS</p>
                <h1 id="list-title" ref={headingRef} tabIndex={-1}>旅行プラン一覧</h1>
              </div>
              <div className={styles.actions} inert={planListQuery.isPending}>
                <Link className={styles.createLink} href={RoutePath.TravelPlanCreate} prefetch={false}>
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

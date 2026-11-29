'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { michiHeaderId } from '@/ui/layouts/MichiShell/michiHeaderId'
import { useQueryExecution } from '@/framework/query/useQueryExecution'
import { useTravelPlanListUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase'
import { LoadingContent, LoadingRegion } from '@/ui/parts/LoadingRegion/LoadingRegion'
import { notifyError } from '@/ui/support/feedback/notifyError'
import { PlanCard } from '../PlanCard/PlanCard'
import styles from './PlanList.module.css'

const refreshLabel = '旅行プラン一覧を更新'
const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

export function PlanList() {
  const useCase = useTravelPlanListUseCase()
  const {
    data,
    isPending: loading,
    isSuccess,
    isError:   failed,
    failureId,
    refresh:   refreshPlans,
  } = useQueryExecution(useCase)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const refreshRef = useRef<HTMLButtonElement>(null)
  const restoreFocusOnSuccess = useRef(false)
  const notifiedFailure = useRef<symbol | undefined>(undefined)

  useLayoutEffect(function restoreFocusAfterRefresh() {
    if (loading || !restoreFocusOnSuccess.current) {
      return
    }

    restoreFocusOnSuccess.current = false
    if (isSuccess && document.activeElement === document.body) {
      refreshRef.current?.focus({ preventScroll: true })
    }
  }, [loading, isSuccess])

  useEffect(function notifyPlanListQueryFailure() {
    if (failureId === undefined || notifiedFailure.current === failureId) {
      return
    }

    notifiedFailure.current = failureId
    notifyError(errorNotice, {
      closeOnClick: true,
      canFocusOnReveal: () => Boolean(headingRef.current?.getClientRects().length),
      restoreFocus: () => {
        const heading = headingRef.current
        if (!heading?.isConnected || heading.getClientRects().length === 0) {
          return false
        }

        const action = refreshRef.current
        const focusTarget = action?.closest('[inert]') ? heading : action
        focusTarget?.focus({ preventScroll: true })
        return document.activeElement === focusTarget
      },
    })
  }, [failureId])

  function refresh() {
    const hadFocus = document.activeElement === refreshRef.current
    if (refreshPlans()) {
      restoreFocusOnSuccess.current = hadFocus
    }
  }

  const plans = data ?? []

  return (
      <LoadingRegion
          coverage="viewport"
          anchorId={michiHeaderId}
          isPending={loading}
          label="旅行プランを読み込んでいます…"
      >
        <main className={styles.page}>
          <section className={styles.workspace} aria-labelledby="list-title">
            <header className={styles.heading}>
              <div>
                <p className={styles.kicker}>YOUR JOURNEYS</p>
                <h1 id="list-title" ref={headingRef} tabIndex={-1}>旅行プラン一覧</h1>
              </div>
              <div className={styles.actions} inert={loading}>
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
                    disabled={loading}
                    onClick={refresh}
                >
                  <span className={styles.refreshIcon} aria-hidden="true"/>
                </button>
              </div>
            </header>

            <LoadingContent isPending={loading}>
              {failed && (
                  <div className={styles.error} role="alert">
                    <span>旅行プランの読み込みに失敗しました。右上の更新ボタンから再試行できます。</span>
                  </div>
              )}

              {isSuccess && plans.length === 0 && (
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

'use client'

import { useLayoutEffect, useRef } from 'react'
import type { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'
import { useTravelPlanFindUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanFindUseCase'
import { PlanDetailOverview } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanDetailOverview'
import { useQueryExecution } from '@/framework/cq-execution/query/useQueryExecution'
import { useQueryWatcher } from '@/framework/cq-execution/query/useQueryWatcher'
import { UiError } from '@/framework/error/UiError'
import { headerId } from '@/ui/layouts/Shell/headerId'
import { LoadingRegion } from '@/ui/parts/Loading/Region/LoadingRegion'
import { LoadingContent } from '@/ui/parts/Loading/Region/LoadingContent'
import { LoadingLabel } from '@/ui/support/feedback/LoadingLabel'
import { Toast } from '@/ui/support/feedback/Toast'
import { useTodayYmd } from '@/ui/support/date/useTodayYmd'
import { useQueryRefreshFocus } from '@/ui/support/interaction/useQueryRefreshFocus'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import { PlanDetails } from './PlanDetails'
import styles from './PlanDetail.module.css'

const refreshLabel = '旅行プランを更新'

export function PlanDetail({ id }: { id: TravelPlanId }) {


  /* ===== Query Execution ===== */

  const planFindUseCase = useTravelPlanFindUseCase(id)
  const planFindQuery = useQueryExecution(planFindUseCase)


  /* ===== DOM References / Reactions ===== */

  const refreshRef = useRef<HTMLButtonElement>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const committedScopeId = useRef<symbol | undefined>(undefined)
  const { scopeId } = planFindQuery

  // 通知は画面より長く生存する。復帰先の有効範囲だけを commit に同期し、
  // 未 commit の Render や旧 Scope の通知から現在の Control へ移動させない。
  useLayoutEffect(function commitNoticeFocusScope() {
    committedScopeId.current = scopeId
    return () => {
      committedScopeId.current = undefined
    }
  }, [scopeId])

  const refreshWithFocus = useQueryRefreshFocus(
      planFindQuery,
      refreshRef,
      { loadingStatus: statusRef },
  )

  useQueryWatcher(planFindQuery, {
    onFailure(error) {
      // Failure ごとに別通知。失敗そのものによる Focus 移動は追加しない。
      const noticeScopeId = scopeId
      Toast.error(error.userMessage, {
        closeOnClick: true,
        restoreFocus: () => {
          if (committedScopeId.current !== noticeScopeId) {
            return false
          }
          const trigger = refreshRef.current
          if (!trigger?.isConnected || trigger.disabled || trigger.closest('[inert]')) {
            return false
          }
          return focusAndReveal(trigger)
        },
      })
    },
  })


  /* ===== View Model / Derived State ===== */

  const today = useTodayYmd()
  const overview = planFindQuery.data === undefined
      ? undefined
      : PlanDetailOverview.from(planFindQuery.data, today)
  const errorMessage = planFindQuery.isError
      ? planFindQuery.error === undefined
          ? '旅行プランの読み込みに失敗しました。'
          : UiError.from(planFindQuery.error).userMessage || '旅行プランの読み込みに失敗しました。'
      : undefined


  /* ===== Render ===== */

  return (
      <LoadingRegion
          coverage="viewport"
          anchorId={headerId}
          label={LoadingLabel.TravelPlanFetch}
          isPending={planFindQuery.isPending}
          statusRef={statusRef}
      >
        <main className={styles.page}>
          <LoadingContent isPending={planFindQuery.isPending}>
            <section className={styles.workspace} aria-labelledby="detail-page-title">
              <header className={styles.heading}>
                <div>
                  <p className={styles.kicker}>YOUR JOURNEY</p>
                  <h1 id="detail-page-title">旅行プラン詳細</h1>
                </div>
                <div className={styles.actions}>
                  {overview && (
                      <span className={styles.editLink} role="link" aria-disabled="true" tabIndex={-1}>編集する</span>
                  )}
                  <button
                      className={styles.refreshButton}
                      ref={refreshRef}
                      type="button"
                      aria-label={refreshLabel}
                      title={refreshLabel}
                      aria-busy={planFindQuery.isPending}
                      disabled={planFindQuery.isPending}
                      onClick={refreshWithFocus}
                  >
                    <span className={styles.refreshIcon} aria-hidden="true"/>
                  </button>
                </div>
              </header>
              {errorMessage !== undefined && (
                  <div className={styles.error} role="alert">
                    {errorMessage}表示を復旧するには右上の更新ボタンから再試行してください。
                  </div>
              )}
              <PlanDetails overview={overview}/>
            </section>
          </LoadingContent>
        </main>
      </LoadingRegion>
  )
}

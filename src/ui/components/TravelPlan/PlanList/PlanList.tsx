'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { type CloseButtonProps, ToastContainer, toast } from 'react-toastify'
import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'
import { useQueryExecution } from '@/query/useQueryExecution'
import { useTravelPlanListUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanListUseCase'
import { PlanCard } from '../PlanCard/PlanCard'
import { TravelPlanLoadingContent, TravelPlanLoadingRegion } from '../TravelPlanLoadingRegion/TravelPlanLoadingRegion'
import styles from './PlanList.module.css'

const refreshLabel = '旅行プラン一覧を更新'
const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

function NoticeClose({ closeToast, restoreFocus }:
    CloseButtonProps & { restoreFocus: () => void }) {

  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(function revealAndFocusNoticeClose() {
    const closeButton = closeRef.current
    const stack = closeButton?.closest(`.${styles.toastContainer}`)

    if (stack) {
      stack.scrollTop = 0
    }

    if (document.activeElement === document.body) {
      closeButton?.focus({ preventScroll: true })
    }
  }, [])

  return (
      <button
          className={styles.toastClose}
          ref={closeRef}
          type="button"
          aria-label="通知を閉じる"
          onClick={(event) => {
            event.stopPropagation()
            closeToast(true)
            restoreFocus()
          }}
      >
        <svg aria-hidden="true" viewBox="0 0 14 16" width={14} height={16}>
          <path
              fillRule="evenodd"
              d="M7.71 8.23l3.75 3.75-1.48 1.48-3.75-3.75-3.75 3.75L1 11.98l3.75-3.75L1 4.48 2.48 3l3.75 3.75L9.98 3l1.48 1.48-3.75 3.75z"
          />
        </svg>
      </button>
  )
}

export function PlanList({ currentHref }: { currentHref: string }) {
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

  const notificationId = useId()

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
    toast.error(errorNotice, { containerId: notificationId })
  }, [failureId, notificationId])

  function refresh() {
    const hadFocus = document.activeElement === refreshRef.current
    if (refreshPlans()) {
      restoreFocusOnSuccess.current = hadFocus
    }
  }

  function restoreToastFocus() {
    const action = refreshRef.current
    const focusTarget = action?.closest('[inert]') ? headingRef.current : action
    focusTarget?.focus({ preventScroll: true })
  }

  const plans = data ?? []

  return (
      <div className={shellStyles.shell}>
        <MichiHeader
            currentPage="travel-plans"
            travelPlansHref={currentHref}
        />

        <TravelPlanLoadingRegion coverage="viewport" isPending={loading}>
          <div className={shellStyles.notifications}>
            <ToastContainer
                containerId={notificationId}
                aria-label="エラー通知"
                className={styles.toastContainer}
                toastClassName={styles.toast}
                role="alert"
                position="top-right"
                autoClose={false}
                newestOnTop
                closeOnClick
                draggable={false}
                hideProgressBar
                closeButton={(props) => <NoticeClose {...props} restoreFocus={restoreToastFocus}/>}
            />
          </div>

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

              <TravelPlanLoadingContent isPending={loading}>
                {failed && (
                    <div className={styles.error} role="alert">
                      <span>旅行プランの読み込みに失敗しました。右上の更新ボタンから再試行できます。</span>
                    </div>
                )}

                {isSuccess && plans.length === 0 && (
                    <p className={styles.empty}>旅行プランはまだありません。最初の旅を作成してください。</p>
                )}

                {plans.length > 0 && (
                    <ul
                        className={styles.cards}
                        aria-label="旅行プラン"
                        role="list"
                    >
                      {plans.map(
                          (plan, index) =>
                              <PlanCard
                                  key={plan.id}
                                  plan={plan}
                                  eager={index === 0}
                                  heading="h2"
                              />
                      )}
                    </ul>
                )}
              </TravelPlanLoadingContent>
            </section>
          </main>
        </TravelPlanLoadingRegion>
      </div>
  )
}

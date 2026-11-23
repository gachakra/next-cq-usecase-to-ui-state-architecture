'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { type Id, ToastContainer, toast } from 'react-toastify'
import shellStyles from '@/components/michi-shell.module.css'
import type { QueryExecution } from '@/query/QueryExecution'
import { useQueryExecution } from '@/query/useQueryExecution'
import type { TravelPlanSummary } from '../../../domain/TravelPlanSummary'
import { useTravelPlanListUseCase } from '../../../usecases/useTravelPlanListUseCase'
import styles from './HomeJourney.module.css'
import { PlanCard } from '../PlanCard/PlanCard'
import { japanCalendarDate, selectHomeJourneyPlans } from './selectHomeJourneyPlans'
import { TravelPlanLoadingContent, TravelPlanLoadingRegion } from '../TravelPlanLoadingRegion/TravelPlanLoadingRegion'

const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

export function HomeJourney() {
  const useCase = useTravelPlanListUseCase()
  const execution = useQueryExecution(useCase)
  return <HomeJourneyContent execution={execution}/>
}

export function UnavailableHomeJourney() {
  return <HomeJourneyContent/>
}

function HomeJourneyContent({ execution }: { execution?: QueryExecution<readonly TravelPlanSummary[]> }) {
  const {
    data,
    error,
    isPending = false,
    isSuccess = false,
    isError = false,
    completedAt,
    failureId,
    refresh,
  } = execution ?? {}

  const headingRef = useRef<HTMLHeadingElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const allPlansRef = useRef<HTMLAnchorElement>(null)
  const restoreFocus = useRef(false)
  const noticeIdRef = useRef<Id | null>(null)
  const notifiedFailure = useRef<symbol | undefined>(undefined)
  const headingId = useId()
  const notificationId = useId()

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
    const noticeId = noticeIdRef.current
    if (noticeId !== null && toast.isActive(noticeId, notificationId)) {
      return
    }

    noticeIdRef.current = toast.error(errorNotice, { containerId: notificationId })
  }, [failureId, notificationId])

  function retry() {
    const hadFocus = document.activeElement === retryRef.current
    if (isError && refresh?.()) {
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
  else if (execution === undefined) {
    status = '旅行プランは現在利用できません。'
  }

  return (
      <TravelPlanLoadingRegion coverage="viewport" isPending={isPending}>
        {execution !== undefined && (
            <div className={shellStyles.notifications}>
              <ToastContainer
                  containerId={notificationId}
                  aria-label="エラー通知"
                  className={styles.noticeContainer}
                  toastClassName={styles.notice}
                  role="alert"
                  position="top-right"
                  autoClose={false}
                  closeOnClick={false}
                  draggable={false}
                  hideProgressBar
                  closeButton={({ closeToast }) => (
                      <button
                          className={styles.noticeClose}
                          type="button"
                          aria-label="通知を閉じる"
                          onClick={() => {
                            closeToast(true)
                            // 通知を作った時点の状態ではなく、現在の操作先を確認する。
                            const action = retryRef.current ?? allPlansRef.current
                            const focusTarget = action?.closest('[inert]') ? headingRef.current : action
                            focusTarget?.focus()
                          }}
                      >
                        <svg aria-hidden="true" viewBox="0 0 14 16" width={14} height={16}>
                          <path
                              d="M7.71 8.23l3.75 3.75-1.48 1.48-3.75-3.75-3.75 3.75L1 11.98l3.75-3.75L1 4.48 2.48 3l3.75 3.75L9.98 3l1.48 1.48-3.75 3.75z"
                          />
                        </svg>
                      </button>
                  )}
              />
            </div>
        )}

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

              <TravelPlanLoadingContent isPending={isPending}>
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
              </TravelPlanLoadingContent>
            </section>
          </div>
        </main>
      </TravelPlanLoadingRegion>
  )
}

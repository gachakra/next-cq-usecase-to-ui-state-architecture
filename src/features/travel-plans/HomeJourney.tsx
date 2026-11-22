'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useLayoutEffect, useRef } from 'react'
import { type Id, ToastContainer, toast } from 'react-toastify'
import type { QueryExecution } from '@/query/QueryExecution'
import { useQueryExecution } from '@/query/useQueryExecution'
import styles from './home-journey.module.css'
import { PlanCard } from './PlanCard'
import type { PlanListPreviewScenario } from './planListPreviewScenario'
import { japanCalendarDate, selectHomeJourneyPlans } from './selectHomeJourneyPlans'
import type { TravelPlanSummary } from './TravelPlanSummary'
import { useTravelPlanListUseCase } from './useTravelPlanListUseCase'

const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

export function HomeJourney({ scenario }: { scenario: PlanListPreviewScenario | null }) {
  return scenario === null
      ? <HomeJourneyContent/>
      : <HomeJourneyPreview scenario={scenario}/>
}

function HomeJourneyPreview({ scenario }: { scenario: PlanListPreviewScenario }) {
  const useCase = useTravelPlanListUseCase(scenario)
  const execution = useQueryExecution(useCase)
  return <HomeJourneyContent execution={execution}/>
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

  const attachRetryButton = useCallback((button: HTMLButtonElement | null) => {
    if (button === null) {
      return
    }

    retryRef.current = button
    return () => {
      // DOM から外れる前に、消える再試行ボタンがフォーカスされているかを確認する。
      restoreFocus.current = document.activeElement === button
      retryRef.current = null
    }
  }, [])

  useLayoutEffect(() => {
    if (isSuccess && restoreFocus.current && document.activeElement === document.body) {
      headingRef.current?.focus()
    }
    restoreFocus.current = false
  }, [isPending, isSuccess])

  useEffect(() => {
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
    if (isError) {
      refresh?.()
    }
  }

  const showRetry = error !== undefined
  const noPlans = isSuccess && data?.length === 0
  const plans = isSuccess && data !== undefined && completedAt !== undefined
      ? selectHomeJourneyPlans(data, japanCalendarDate(new Date(completedAt)))
      : []

  let status = ''
  if (isPending) {
    status = '旅行プランを読み込み中…'
  }
  else if (noPlans) {
    status = '旅行プランはまだありません。'
  }
  else if (isSuccess && plans.length === 0) {
    status = '旅行中またはこれから出発する旅行プランはありません。'
  }
  else if (execution === undefined) {
    status = '旅行プランは現在利用できません。'
  }

  return (
      <>
        {execution !== undefined && (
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
                          const focusTarget = retryRef.current ?? allPlansRef.current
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

              <div aria-busy={isPending}>
                {showRetry && (
                    <div className={styles.error}>
                      {isError && <p role="alert">旅行プランの読み込みに失敗しました。</p>}
                      <button
                          className={styles.action}
                          ref={attachRetryButton}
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
              </div>

              <Link className={`${styles.action} ${styles.allLink}`} href="/travel-plans" ref={allPlansRef}>
                すべてのプランを見る
              </Link>
            </section>
          </div>
        </main>
      </>
  )
}

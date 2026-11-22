'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { type CloseButtonProps, ToastContainer, toast } from 'react-toastify'
import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'
import { PlanCard } from './PlanCard'
import { PlanListLoading } from './plan-list-loading'
import styles from './plan-list.module.css'
import type { TravelPlanListReader } from './travelPlanListRead'
import { useTravelPlanListRequest } from './useTravelPlanListRequest'

const refreshLabel = '旅行プラン一覧を更新'
const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

function NoticeClose({ closeToast, restoreFocus }:
    CloseButtonProps & { restoreFocus: () => void }) {

  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const closeButton = closeRef.current
    const stack = closeButton?.closest(`.${styles.toastContainer}`)

    if (stack) {
      stack.scrollTop = 0
    }

    closeButton?.focus({ preventScroll: true })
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

export function PlanList({
  loadPlans,
  currentHref,
}: {
  loadPlans: TravelPlanListReader
  currentHref: string
}) {
  const { state, refresh: refreshPlans } = useTravelPlanListRequest(loadPlans)

  const dialogRef = useRef<HTMLDivElement>(null)
  const refreshRef = useRef<HTMLButtonElement>(null)
  const restoreFocusOnSuccess = useRef(false)

  const loadingLabelId = useId()
  const notificationId = useId()

  const loading = state.kind === 'loading' || state.kind === 'refreshing'
  const failed = state.kind === 'failed'

  useLayoutEffect(() => {
    if (loading) {
      dialogRef.current?.focus({ preventScroll: true })
    }
    else {
      if (!failed && restoreFocusOnSuccess.current) {
        refreshRef.current?.focus({ preventScroll: true })
      }
      restoreFocusOnSuccess.current = false
    }
  }, [loading, failed])

  useEffect(() => {
    if (state.kind === 'failed') {
      toast.error(
          errorNotice, {
            containerId: notificationId
          }
      )
    }
  }, [state, notificationId])

  function refresh() {
    if (!loading && refreshPlans()) {
      restoreFocusOnSuccess.current = true
    }
  }

  const plans = state.kind === 'loaded' || state.kind === 'refreshing' ? state.plans : []

  return (
      <div className={shellStyles.shell}>
        <div inert={loading}>

          <MichiHeader
              currentPage="travel-plans"
              travelPlansHref={currentHref}
          />

          <main className={styles.page}>
            <section className={styles.workspace} aria-labelledby="list-title" aria-busy={loading}>
              <header className={styles.heading}>
                <div>
                  <p className={styles.kicker}>YOUR JOURNEYS</p>
                  <h1 id="list-title">旅行プラン一覧</h1>
                </div>
                <div className={styles.actions}>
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
                      aria-busy={loading}
                      disabled={loading}
                      onClick={refresh}
                  >
                    <span className={styles.refreshIcon} aria-hidden="true"/>
                  </button>
                </div>
              </header>

              {failed && (
                  <div className={styles.error} role="alert">
                    <span>旅行プランの読み込みに失敗しました。右上の更新ボタンから再試行できます。</span>
                  </div>
              )}

              {state.kind === 'loaded' && plans.length === 0 && (
                  <p className={styles.empty}>旅行プランはまだありません。最初の旅を作成してください。</p>
              )}

              {plans.length > 0 && (
                  <ul className={styles.cards}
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
            </section>
          </main>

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
              closeButton={(props) => (
                  <NoticeClose {...props}
                               restoreFocus={
                                 () =>
                                     refreshRef.current?.focus({ preventScroll: true })
                               }
                  />
              )}
          />
        </div>

        {loading
            && <PlanListLoading
                dialogRef={dialogRef}
                labelId={loadingLabelId}
            />}
      </div>
  )
}

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { type CloseButtonProps, ToastContainer, toast } from 'react-toastify'
import { planCover } from './plan-covers'
import { PlanListLoading } from './plan-list-loading'
import styles from './plan-list.module.css'

export type PlanListItem = {
  id: string
  title: string
  ready: boolean
  startDate: string
  endDate: string
  regions: readonly string[]
  visitNames: readonly string[]
}

type ListState =
  | { kind: 'loading'; plans: readonly PlanListItem[] }
  | { kind: 'loaded'; plans: readonly PlanListItem[] }
  | { kind: 'error' }

const refreshLabel = '旅行プラン一覧を更新'
const errorNotice = '現在、一覧を読み込めません。少し時間をおいてお試しください。'

function PlanCard({ plan, eager }: { plan: PlanListItem; eager: boolean }) {
  return (
    <li className={styles.card}>
      <Image
        className={styles.cover}
        src={`/plan-list/${planCover(plan.visitNames)}`}
        width={480}
        height={288}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        unoptimized
      />
      <div>
        <div className={styles.cardHeading}>
          <h2 className={styles.cardTitle}>
            <Link
              className={styles.cardLink}
              href={`/travel-plans/${encodeURIComponent(plan.id)}`}
              prefetch={false}
            >
              {plan.title}
            </Link>
          </h2>
          <span className={styles.badge}>{plan.ready ? '準備完了' : '下書き'}</span>
        </div>
        <p className={styles.dates}>
          <time dateTime={plan.startDate}>{plan.startDate}</time>
          {' — '}
          <time dateTime={plan.endDate}>{plan.endDate}</time>
        </p>
        <p className={styles.regions}>{plan.regions.join('・')}</p>
      </div>
      <span className={styles.openCue} aria-hidden="true">
        プランを開く <span>›</span>
      </span>
    </li>
  )
}

function NoticeClose({ closeToast, restoreFocus }: CloseButtonProps & { restoreFocus: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const closeButton = closeRef.current
    const stack = closeButton?.closest(`.${styles.toastContainer}`)
    if (stack) stack.scrollTop = 0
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
  loadPlans: (signal: AbortSignal) => Promise<readonly PlanListItem[]>
  currentHref: string
}) {
  const [state, setState] = useState<ListState>({ kind: 'loading', plans: [] })
  const requestRef = useRef<AbortController | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const refreshRef = useRef<HTMLButtonElement>(null)
  const restoreFocusOnSuccess = useRef(false)
  const loadingLabelId = useId()
  const notificationId = useId()
  const loading = state.kind === 'loading'
  const failed = state.kind === 'error'

  const load = useCallback(() => {
    const request = new AbortController()
    requestRef.current = request

    void Promise.resolve()
      .then(() => loadPlans(request.signal))
      .then(
        (plans) => {
          if (!request.signal.aborted) setState({ kind: 'loaded', plans })
        },
        () => {
          if (!request.signal.aborted) setState({ kind: 'error' })
        },
      )
      .finally(() => {
        if (requestRef.current === request) requestRef.current = null
      })
  }, [loadPlans])

  useEffect(() => {
    load()
    return () => {
      requestRef.current?.abort()
      requestRef.current = null
    }
  }, [load])

  useLayoutEffect(() => {
    if (loading) {
      dialogRef.current?.focus({ preventScroll: true })
    } else {
      if (!failed && restoreFocusOnSuccess.current) refreshRef.current?.focus({ preventScroll: true })
      restoreFocusOnSuccess.current = false
    }
  }, [loading, failed])

  useEffect(() => {
    if (state.kind === 'error') toast.error(errorNotice, { containerId: notificationId })
  }, [state, notificationId])

  function refresh() {
    if (requestRef.current || loading) return
    restoreFocusOnSuccess.current = true
    setState({ kind: 'loading', plans: state.kind === 'loaded' ? state.plans : [] })
    load()
  }

  const plans = state.kind === 'error' ? [] : state.plans

  return (
    <div className={styles.shell}>
      <div inert={loading}>
        <header className={styles.header}>
          <Link className={styles.brand} href="/" aria-label="Michi ホーム">
            <span className={styles.brandMark} aria-hidden="true">路</span>
            <span><strong>Michi</strong><small>TRAVEL NOTES</small></span>
          </Link>
          <nav className={styles.nav} aria-label="メインナビゲーション">
            <Link href="/">ホーム</Link>
            <Link href={currentHref} aria-current="page">旅行プラン一覧</Link>
            <Link href="/places" prefetch={false}>場所の一覧</Link>
          </nav>
        </header>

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
                  <span className={styles.refreshIcon} aria-hidden="true" />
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
              <ul className={styles.cards} aria-label="旅行プラン" role="list">
                {plans.map((plan, index) => <PlanCard key={plan.id} plan={plan} eager={index === 0} />)}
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
            <NoticeClose {...props} restoreFocus={() => refreshRef.current?.focus({ preventScroll: true })} />
          )}
        />
      </div>

      {loading && <PlanListLoading dialogRef={dialogRef} labelId={loadingLabelId} />}
    </div>
  )
}

'use client'

import Link from 'next/link'
import { RoutePath } from '@/ui/support/navigation/RoutePath'
import { useRouter } from 'next/navigation'
import { startTransition, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import { TravelPlanContentForm } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm'
import { useTravelPlanCreateUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanCreateUseCase'
import { useCommandExecution } from '@/framework/cq-execution/command/useCommandExecution'
import { useCommandWatcher } from '@/framework/cq-execution/command/useCommandWatcher'
import { LoadingLabel } from '@/ui/support/feedback/LoadingLabel'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import { notifyError } from '@/ui/support/feedback/notifyError'
import { notifySuccess } from '@/ui/support/feedback/notifySuccess'
import { BlockingLoadingDialog } from '@/ui/parts/BlockingLoadingDialog/BlockingLoadingDialog'
import { DestinationRegionPicker } from './DestinationRegionPicker'
import { HighlightEditor } from './HighlightEditor'
import { PlanCreateDraft } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanCreateDraft'
import styles from './PlanCreate.module.css'

// 保存は確定済みであっても、Route が切り替わらない場合は無限に操作を抑止しない。
// この期限は Next Router の navigation cancellation を意味しない。
const NavigationWaitMs = 15_000

const NavigationPhase = {
  Idle: 'idle',
  Moving: 'moving',
  Recovery: 'recovery',
} as const

type NavigationPhase = typeof NavigationPhase[keyof typeof NavigationPhase]

/**
 * Create の編集 scope と Application Operation を接続する画面。
 * Form / Command の表示 snapshot と、通知・Focus・Navigation の命令的反応を分離する。
 * 必須 Completion reaction の購読は、この画面内の個別 Form field や Dialog に委ねない。
 */
export function PlanCreate({ initialRegionIds }: { initialRegionIds: readonly RegionId[] }) {


  /* ===== Dependencies ===== */

  const router = useRouter()
  const id = useId()


  /* ===== Local State ===== */

  const [draft, setDraft] = useState(() => PlanCreateDraft.new(initialRegionIds))
  const [navigationPhase, setNavigationPhase] = useState<NavigationPhase>(NavigationPhase.Idle)
  const { form } = draft


  /* ===== Command Execution ===== */

  const planCreateUseCase = useTravelPlanCreateUseCase()
  const planCreateCommand = useCommandExecution(planCreateUseCase)


  /* ===== Local Interaction / Focus ===== */

  const submitButton = useRef<HTMLButtonElement>(null)
  const submitGate = useRef(false)
  const submitOrigin = useRef<Element | null>(null)
  const failureFocus = useRef<{ readonly origin: Element | null } | undefined>(undefined)
  const recoveryButton = useRef<HTMLButtonElement>(null)


  /* ===== View Model / Derived State ===== */

  const isBlocking = planCreateCommand.isPending || navigationPhase === NavigationPhase.Moving
  const canEdit = !isBlocking && !planCreateCommand.isSuccess
  // 逆順の編集中も確定後に有効になるなら submit 可能。別の入力 State は持たない。
  const canCreate = canEdit && TravelPlanContentForm.isValid(TravelPlanContentForm.orderDates(form))


  /* ===== Navigation / Focus Operations ===== */

  function restoreSubmitFocus(): boolean {
    const target = submitButton.current
    return Boolean(target?.isConnected && !target.disabled && focusAndReveal(target))
  }

  function navigateToList() {
    // Command の完了 snapshot と同じ通常の優先度で Navigation の開始を表現する。
    // Router 操作だけを Transition に入れ、Command の開始更新とは混同しない。
    setNavigationPhase(NavigationPhase.Moving)
    startTransition(() => {
      try {
        router.replace(RoutePath.TravelPlanList)
      }
      catch {
        setNavigationPhase(NavigationPhase.Recovery)
      }
    })
  }


  /* ===== Synchronization / Reactions ===== */

  useCommandWatcher(planCreateCommand, {
    onSuccess: () => {
      // Gate は解除しない。後続 navigation の失敗は再 POST の理由にならない。
      // Notification の失敗が必須 Navigation の開始を妨げないよう、先に開始する。
      navigateToList()
      notifySuccess('旅行プランを作成しました。')
    },
    onFailure: uiError => {
      submitGate.current = false
      failureFocus.current = { origin: submitOrigin.current }
      notifyError(uiError.userMessage, {
        closeOnClick: true,
        restoreFocus: restoreSubmitFocus,
      })
    },
  })

  useEffect(function boundNavigationWait() {
    if (navigationPhase !== NavigationPhase.Moving) {
      return
    }

    const timeout = window.setTimeout(() => {
      setNavigationPhase(current => current === NavigationPhase.Moving
          ? NavigationPhase.Recovery
          : current)
    }, NavigationWaitMs)

    return () => window.clearTimeout(timeout)
  }, [navigationPhase])

  useLayoutEffect(function restoreFocusAfterFailure() {
    if (isBlocking || !failureFocus.current) {
      return
    }

    const { origin } = failureFocus.current
    failureFocus.current = undefined
    // Dialog の cleanup が済んでから、別の明示的な Focus 操作がない場合だけ復帰する。
    if (document.activeElement === document.body || document.activeElement === origin) {
      const target = submitButton.current
      if (target?.isConnected && !target.disabled) {
        focusAndReveal(target)
      }
    }
    // 同一 batch で開始・失敗が確定しても、表示 pending の変化だけに依存しない。
  })

  useLayoutEffect(function focusNavigationRecovery() {
    if (navigationPhase === NavigationPhase.Recovery && document.activeElement === document.body) {
      focusAndReveal(recoveryButton.current)
    }
  }, [navigationPhase])


  /* ===== Actions ===== */

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    // 通常 UI Event の同期 gate。Command 自体の aggregate pending を
    // ref で複製するのではなく、同一 Render 内の二重起動を拒否する。
    const committed = PlanCreateDraft.commitDates(draft)
    if (submitGate.current || !canEdit || !TravelPlanContentForm.isValid(committed.form)) {
      return
    }

    submitGate.current = true
    submitOrigin.current = document.activeElement
    // Focus が date input にあるままの暗黙 submit でも同じ確定値を表示・送信する。
    setDraft(PlanCreateDraft.commitDates)
    void planCreateCommand.execute(TravelPlanContentForm.toInput(committed.form))
  }


  /* ===== Render ===== */

  return (
      <main className={styles.page}>
        <section className={styles.workspace} aria-labelledby={id + '-title'} aria-busy={isBlocking}>
          <header className={styles.heading}>
            <div>
              <p className={styles.kicker}>A NEW JOURNEY</p>
              <h1 id={id + '-title'}>旅行プランを作成</h1>
              <p className={styles.intro}>旅の基本情報を入力してください。</p>
            </div>
            {!planCreateCommand.isSuccess && (
                <Link className={styles.cancel} href={RoutePath.TravelPlanList} prefetch={false}>作成をやめる</Link>
            )}
          </header>
          <form className={styles.form} onSubmit={submit}>
            <fieldset className={styles.fields} disabled={!canEdit}>
              <legend className={styles.srOnly}>新しい旅行プランの基本情報</legend>
              <div className={styles.field}>
                <label htmlFor={id + '-name'}>プラン名</label>
                <input
                    id={id + '-name'}
                    type="text"
                    required
                    maxLength={80}
                    value={form.title}
                    onChange={event => {
                      const title = event.target.value
                      setDraft(current => PlanCreateDraft.changeTitle(current, title))
                    }}
                />
              </div>
              <DestinationRegionPicker
                  selectedIds={form.destinationRegionIds}
                  disabled={!canEdit}
                  onChange={ids => setDraft(current => PlanCreateDraft.changeRegions(current, ids))}
              />
              <div className={styles.dates}>
                <div className={styles.field}>
                  <label htmlFor={id + '-start'}>出発日</label>
                  <input
                      id={id + '-start'}
                      type="date"
                      required
                      min="0001-01-01"
                      max="9999-12-31"
                      value={form.startDate}
                      onBlur={() => setDraft(PlanCreateDraft.commitDates)}
                      onChange={event => {
                        const value = event.target.value
                        setDraft(current => PlanCreateDraft.changeStartDate(current, value))
                      }}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor={id + '-end'}>帰着日（任意）</label>
                  <input
                      id={id + '-end'}
                      type="date"
                      min="0001-01-01"
                      max="9999-12-31"
                      value={form.endDate}
                      onBlur={() => setDraft(PlanCreateDraft.commitDates)}
                      onChange={event => {
                        const value = event.target.value
                        setDraft(current => PlanCreateDraft.changeEndDate(current, value))
                      }}
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label htmlFor={id + '-description'}>旅程の補足説明</label>
                <textarea
                    id={id + '-description'}
                    rows={4}
                    value={form.description}
                    onChange={event => {
                      const description = event.target.value
                      setDraft(current => ({ ...current, form: { ...current.form, description } }))
                    }}
                />
              </div>
              <HighlightEditor
                  rowKeys={draft.highlightKeys}
                  values={form.highlights}
                  disabled={!canEdit}
                  onAdd={() => setDraft(PlanCreateDraft.addHighlight)}
                  onChange={(key, value) => setDraft(current => PlanCreateDraft.changeHighlight(
                      current,
                      key,
                      value,
                  ))}
                  onRemove={key => setDraft(current => PlanCreateDraft.removeHighlight(current, key))}
              />
            </fieldset>
            <div className={styles.actions}>
              {!planCreateCommand.isSuccess && (
                  <Link className={styles.cancel} href={RoutePath.TravelPlanList} prefetch={false}>作成をやめる</Link>
              )}
              <button
                  ref={submitButton}
                  type="submit"
                  className={styles.submit}
                  disabled={!canCreate}
              >
                {isBlocking && <span className={styles.spinner} aria-hidden="true"/>}
                作成する
              </button>
            </div>
          </form>
          {planCreateCommand.isSuccess && navigationPhase === NavigationPhase.Recovery && (
              <div className={styles.recovery}>
                <p role="status">旅行プランは作成済みです。一覧への移動が完了していません。</p>
                <button
                    ref={recoveryButton}
                    className={styles.submit}
                    type="button"
                    onClick={navigateToList}
                >
                  一覧へ移動
                </button>
              </div>
          )}
        </section>
        {isBlocking && <BlockingLoadingDialog label={LoadingLabel.TravelPlanSave}/>}
      </main>
  )
}

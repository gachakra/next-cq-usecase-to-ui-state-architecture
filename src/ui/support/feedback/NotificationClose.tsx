import { useEffect, useRef } from 'react'
import type { CloseButtonProps } from 'react-toastify'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import styles from './ApplicationToast.module.css'

type NotificationCloseProps = Pick<CloseButtonProps, 'closeToast'> & {
  restoreFocus: () => boolean
  canFocusOnReveal?: () => boolean
}

export function NotificationClose({
  closeToast,
  restoreFocus,
  canFocusOnReveal,
}: NotificationCloseProps) {


  /* ===== DOM References ===== */

  const closeRef = useRef<HTMLButtonElement>(null)


  /* ===== Effects: Notice Reveal ===== */

  useEffect(function revealLatestNotice() {
    const closeButton = closeRef.current
    const stack = closeButton?.closest(`.${styles.container}`)
    const focusedElement = document.activeElement
    if (stack) {
      if (focusedElement && stack.contains(focusedElement)) {
        focusedElement.scrollIntoView({ block: 'nearest' })
      }
      else {
        stack.scrollTop = 0
      }
    }

    if (focusedElement === document.body && canFocusOnReveal?.()) {
      focusAndReveal(closeButton)
    }
  }, [canFocusOnReveal])


  /* ===== Render ===== */

  return (
      <button
          className={styles.close}
          ref={closeRef}
          type="button"
          aria-label="通知を閉じる"
          onClick={(event) => {
            event.stopPropagation()
            const closeButton = event.currentTarget
            const closeHadFocus = document.activeElement === closeButton
            closeToast(true)
            const focusRestored = restoreFocus()
            if (!focusRestored && closeHadFocus) {
              focusRemainingNotice(closeButton)
            }
          }}
      >
        <svg aria-hidden="true" viewBox="0 0 14 16" width={14} height={16}>
          <path d="M7.71 8.23l3.75 3.75-1.48 1.48-3.75-3.75-3.75 3.75L1 11.98l3.75-3.75L1 4.48 2.48 3l3.75 3.75L9.98 3l1.48 1.48-3.75 3.75z"/>
        </svg>
      </button>
  )
}

function focusRemainingNotice(closedButton: HTMLButtonElement) {
  const stack = closedButton.closest(`.${styles.container}`)
  const buttons = stack?.querySelectorAll<HTMLButtonElement>(`:is([role="alert"], [role="status"]) .${styles.close}`)
  const nextButton = Array.from(buttons ?? []).find((button) => button !== closedButton)
  focusAndReveal(nextButton)
}

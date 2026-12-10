'use client'

import { useLayoutEffect, useRef } from 'react'
import { LoadingIndicator } from '../LoadingIndicator/LoadingIndicator'
import styles from './BlockingLoadingDialog.module.css'

/**
 * 保存等の操作中、Shell の Header・Footer・通知を含む文書全体を操作不能にする。
 * Mount が操作抑止の有効期間。native modal の Top Layer と DOM focus / scroll lock を
 * React の Layout Effect に同期し、Query の Header 下 LoadingRegion には影響させない。
 * ブラウザ自体の Back / Reload 等を制限する契約ではない。
 */
export function BlockingLoadingDialog({ label }: { label: string }) {


  /* ===== DOM References ===== */

  const dialogRef = useRef<HTMLDialogElement>(null)


  /* ===== Effects: Modal Lifecycle ===== */

  useLayoutEffect(function showBlockingModal() {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }

    const root = document.documentElement
    const previousOverflow = root.style.getPropertyValue('overflow')
    const previousPriority = root.style.getPropertyPriority('overflow')

    dialog.showModal()
    root.style.setProperty('overflow', 'hidden')
    dialog.focus({ preventScroll: true })

    return () => {
      if (dialog.open) {
        dialog.close()
      }
      if (previousOverflow) {
        root.style.setProperty('overflow', previousOverflow, previousPriority)
      }
      else {
        root.style.removeProperty('overflow')
      }
    }
  }, [])


  /* ===== Render ===== */

  return (
      <dialog
          ref={dialogRef}
          className={styles.dialog}
          aria-label={label}
          aria-modal="true"
          tabIndex={-1}
          onCancel={event => event.preventDefault()}
          onKeyDown={event => {
            if (event.key === 'Tab' || event.key === 'Escape') {
              event.preventDefault()
            }
          }}
      >
        <div className={styles.status} role="status" aria-live="polite">
          <LoadingIndicator label={label}/>
        </div>
      </dialog>
  )
}

'use client'

import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { LoadingIndicator } from '../Indicator/LoadingIndicator'
import { LoadingContent } from './LoadingContent'
import type { LoadingContentProps } from './LoadingContent'
import styles from './LoadingRegion.module.css'

type LoadingRegionProps = LoadingContentProps & { label: string; statusRef?: RefObject<HTMLDivElement | null> } & (
    | { coverage?: 'local'; anchorId?: string }
    | { coverage: 'viewport'; anchorId: string }
)

/**
 * viewport では基準要素の下端から表示領域の下端まで覆う。
 * local では基準要素の下に見える範囲でインジケーターの位置を調整する。
 * 操作制限の対象は画面側で LoadingContent などを使って指定する。
 * statusRef を渡す画面では一時 Focus 退避先として status を提供する。
 * Focus intent と復帰条件は LoadingRegion が所有しない。
 */
export function LoadingRegion({
  isPending,
  coverage = 'local',
  anchorId,
  label,
  statusRef,
  children,
}: LoadingRegionProps) {


  /* ===== DOM References ===== */

  const regionRef = useRef<HTMLDivElement>(null)
  const internalOverlayRef = useRef<HTMLDivElement>(null)
  const overlayRef = statusRef ?? internalOverlayRef


  /* ===== Effects: Overlay Positioning ===== */

  useLayoutEffect(function positionLoadingOverlay() {
    const region = regionRef.current
    const overlay = overlayRef.current
    if (!isPending || !region || !overlay) {
      return
    }

    const viewport = window.visualViewport
    const anchor = anchorId === undefined ? null : document.getElementById(anchorId)

    const updateGeometry = () => {
      const regionRect = region.getBoundingClientRect()
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
      const visibleTop = Math.max(viewportTop, anchor?.getBoundingClientRect().bottom ?? viewportTop)

      if (coverage === 'viewport') {
        const top = anchor ? visibleTop : Math.max(viewportTop, regionRect.top)
        overlay.style.setProperty('--overlay-top', `${top}px`)
        overlay.style.setProperty('--overlay-height', `${Math.max(0, viewportBottom - top)}px`)
        overlay.dataset.measured = 'true'
      }
      else {
        // ベールは対象全体に残し、表示はスクロール中も見えている範囲に置く。
        const top = Math.max(visibleTop, regionRect.top)
        const height = Math.max(0, Math.min(viewportBottom, regionRect.bottom) - top)
        overlay.style.setProperty('--indicator-top', `${top - regionRect.top}px`)
        overlay.style.setProperty('--indicator-height', `${height}px`)
      }
    }

    updateGeometry()

    const observer = new ResizeObserver(updateGeometry)
    observer.observe(region)
    if (anchor) {
      observer.observe(anchor)
    }
    window.addEventListener('resize', updateGeometry)
    window.addEventListener('scroll', updateGeometry, { capture: true, passive: true })
    viewport?.addEventListener('resize', updateGeometry)
    viewport?.addEventListener('scroll', updateGeometry)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateGeometry)
      window.removeEventListener('scroll', updateGeometry, true)
      viewport?.removeEventListener('resize', updateGeometry)
      viewport?.removeEventListener('scroll', updateGeometry)
      delete overlay.dataset.measured
      overlay.style.removeProperty('--overlay-top')
      overlay.style.removeProperty('--overlay-height')
      overlay.style.removeProperty('--indicator-top')
      overlay.style.removeProperty('--indicator-height')
    }
  }, [anchorId, coverage, isPending, overlayRef])


  /* ===== Render ===== */

  return (
      <div
          className={`${styles.region} ${coverage === 'viewport' ? styles.viewport : styles.local}`}
          data-pending={isPending}
          ref={regionRef}
      >
        {coverage === 'local'
            ? <LoadingContent isPending={isPending}>{children}</LoadingContent>
            : children}
        <div
            className={isPending ? styles.overlay : undefined}
            role="status"
            ref={overlayRef}
            tabIndex={statusRef === undefined ? undefined : -1}
        >
          {isPending && (
              <div className={styles.indicatorPlacement}>
                <LoadingIndicator label={label}/>
              </div>
          )}
        </div>
      </div>
  )
}

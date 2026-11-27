'use client'

import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { TravelPlanLoadingIndicator } from '../TravelPlanLoadingIndicator/TravelPlanLoadingIndicator'
import styles from './TravelPlanLoadingRegion.module.css'

type LoadingContentProps = {
  isPending: boolean
  children: ReactNode
}

/**
 * viewport はシェル内のヘッダー直後に置く。操作制限の対象は画面側で指定する。
 */
export function TravelPlanLoadingRegion({
  isPending,
  coverage = 'local',
  children,
}: LoadingContentProps & {
  coverage?: 'local' | 'viewport'
}) {

  const regionRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(function positionLoadingOverlay() {
    const region = regionRef.current
    const overlay = overlayRef.current
    if (!isPending || !region || !overlay) {
      return
    }

    const viewport = window.visualViewport
    const header = coverage === 'viewport' ? region.previousElementSibling : null

    const updateGeometry = () => {
      const regionRect = region.getBoundingClientRect()
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)

      if (coverage === 'viewport') {
        const headerBottom = header?.getBoundingClientRect().bottom ?? regionRect.top
        const top = Math.max(viewportTop, headerBottom)
        overlay.style.setProperty('--overlay-top', `${top}px`)
        overlay.style.setProperty('--overlay-height', `${Math.max(0, viewportBottom - top)}px`)
        overlay.dataset.measured = 'true'
      }
      else {
        // ベールは対象全体に残し、表示はスクロール中も見えている範囲に置く。
        const top = Math.max(viewportTop, regionRect.top)
        const height = Math.max(0, Math.min(viewportBottom, regionRect.bottom) - top)
        overlay.style.setProperty('--indicator-top', `${top - regionRect.top}px`)
        overlay.style.setProperty('--indicator-height', `${height}px`)
      }
    }

    updateGeometry()

    const observer = new ResizeObserver(updateGeometry)
    observer.observe(region)
    if (header) {
      observer.observe(header)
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
  }, [coverage, isPending])

  return (
      <div
          className={`${styles.region} ${coverage === 'viewport' ? styles.viewport : styles.local}`}
          data-pending={isPending}
          ref={regionRef}
      >
        {coverage === 'local'
            ? <TravelPlanLoadingContent isPending={isPending}>{children}</TravelPlanLoadingContent>
            : children}
        <div className={isPending ? styles.overlay : undefined} role="status" ref={overlayRef}>
          {isPending && (
              <div className={styles.indicatorPlacement}>
                <TravelPlanLoadingIndicator/>
              </div>
          )}
        </div>
      </div>
  )
}

export function TravelPlanLoadingContent({ isPending, children }: LoadingContentProps) {
  return (
      <div aria-busy={isPending}>
        <div inert={isPending}>{children}</div>
      </div>
  )
}

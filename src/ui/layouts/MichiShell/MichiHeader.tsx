'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { michiHeaderId } from './michiHeaderId'
import styles from './michi-shell.module.css'

export function MichiHeader() {
  const pathname = usePublicPathname()
  const headerRef = useRef<HTMLElement>(null)

  useLayoutEffect(function insetScrollTargetsBelowHeader() {
    const header = headerRef.current
    if (!header) {
      return
    }

    const rootStyle = document.documentElement.style
    const updateHeaderHeight = () => {
      rootStyle.setProperty('--michi-header-height', `${header.getBoundingClientRect().height}px`)
    }

    updateHeaderHeight()
    const observer = new ResizeObserver(updateHeaderHeight)
    observer.observe(header)

    return () => {
      observer.disconnect()
      rootStyle.removeProperty('--michi-header-height')
    }
  }, [])

  return (
      <header className={styles.header} id={michiHeaderId} ref={headerRef}>
        <div className={styles.headerContent}>
          <div className={styles.identity}>
            <Link
                className={styles.brand}
                href="/"
                aria-label="Michi #next ホーム"
            >
              <span className={styles.brandMark} aria-hidden="true">路</span>
              <span>
                <span className={styles.brandName}>
                  <strong>Michi</strong> <span className={styles.brandTag}>#next</span>
                </span>
                <small lang="en">TRAVEL NOTES</small>
              </span>
            </Link>
            <span className={styles.prototypeLabel} lang="en">Architecture prototype</span>
          </div>
          <nav className={styles.nav} aria-label="メインナビゲーション">
            <Link href="/" aria-current={pathname === '/' ? 'page' : undefined}>
              ホーム
            </Link>
            <Link href="/travel-plans" aria-current={pathname === '/travel-plans' ? 'page' : undefined}>
              旅行プラン一覧
            </Link>
            <Link
                href="/places"
                aria-current={pathname === '/places' ? 'page' : undefined}
                prefetch={false}
            >
              場所の一覧
            </Link>
          </nav>
        </div>
      </header>
  )
}

/**
 * ナビゲーションの現在地は hydration 後の公開 URL から導出する。
 * Rewrite 先の pathname とブラウザの pathname が異なる場合でも、
 * SSR と初回 hydration では現在地を未確定とし、同じ HTML を生成する。
 * 個別の Rewrite 先や開発用 URL の構造を Header に持ち込まない。
 */
function usePublicPathname(): string | undefined {
  const pathname = usePathname()
  const isHydrated = useSyncExternalStore(
      subscribeToHydration,
      () => true,
      () => false,
  )

  return isHydrated ? pathname : undefined
}

/**
 * 外部イベントの購読は不要。SSR / hydration 用 snapshot から
 * Client 用 snapshot への切替だけを利用する。
 */
function subscribeToHydration() {
  return () => undefined
}

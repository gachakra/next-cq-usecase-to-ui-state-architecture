'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useLayoutEffect, useRef } from 'react'
import { travelPlanTestPaths } from '@/app/(test-pages)/travelPlanTestRoutes'
import { isTravelPlanTestCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/testing/TravelPlanTestCase'
import { michiHeaderId } from './michiHeaderId'
import styles from './michi-shell.module.css'

export function MichiHeader() {
  const pathname = publicPathname(usePathname())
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
            {process.env.NODE_ENV === 'development'
                ? <DevelopmentTravelPlansLink isCurrent={pathname === '/travel-plans'}/>
                : <TravelPlansLink isCurrent={pathname === '/travel-plans'}/>}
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

function publicPathname(pathname: string) {
  if (process.env.NODE_ENV === 'development') {
    // Rewrite 先での SSR と公開 URL での hydration で、同じリンクを現在地にする。
    if (pathname === travelPlanTestPaths['/']) {
      return '/'
    }
    if (pathname === travelPlanTestPaths['/travel-plans']) {
      return '/travel-plans'
    }
  }

  return pathname
}

function DevelopmentTravelPlansLink({ isCurrent }: { isCurrent: boolean }) {
  const testParams = useSearchParams().getAll('test')
  const testCase = isCurrent && testParams.length === 1 ? testParams[0] : undefined
  const href = isTravelPlanTestCase(testCase) ? `/travel-plans?test=${testCase}` : undefined

  return <TravelPlansLink href={href} isCurrent={isCurrent}/>
}

function TravelPlansLink({ href = '/travel-plans', isCurrent }: { href?: string; isCurrent: boolean }) {
  return <Link href={href} aria-current={isCurrent ? 'page' : undefined}>旅行プラン一覧</Link>
}

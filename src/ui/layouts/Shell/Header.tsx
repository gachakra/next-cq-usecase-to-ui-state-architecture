'use client'

import Link from 'next/link'
import { RoutePath } from '@/ui/support/navigation/RoutePath'
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { headerId } from './headerId'
import styles from './Shell.module.css'

export function Header({ navigation }: { navigation: ReactNode }) {


  /* ===== DOM References ===== */

  const headerRef = useRef<HTMLElement>(null)


  /* ===== Effects: Scroll Inset ===== */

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


  /* ===== Render ===== */

  return (
      <header className={styles.header} id={headerId} ref={headerRef}>
        <div className={styles.headerContent}>
          <div className={styles.identity}>
            <Link
                className={styles.brand}
                href={RoutePath.Home}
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
          {navigation}
        </div>
      </header>
  )
}

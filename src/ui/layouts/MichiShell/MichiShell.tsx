import type { ReactNode } from 'react'
import { ToastContainer } from 'react-toastify'
import { applicationToastContainerOptions } from '@/ui/support/feedback/applicationToastContainerOptions'
import { MichiHeader } from './MichiHeader'
import styles from './michi-shell.module.css'

/**
 * Michi 全体で共有する Header / 通知領域 / Footer を構成する。
 * Route Entry と metadata は App Router の layout が所有し、
 * ページ固有の Provider や取得状態はこの Shell へ持ち込まない。
 */
export function MichiShell({ children, navigation }: {
  children: ReactNode
  navigation: ReactNode
}) {
  return (
      <div className={styles.shell}>
        <MichiHeader navigation={navigation}/>
        <ToastContainer {...applicationToastContainerOptions}/>
        {children}
        <footer className={styles.footer} lang="en">
          <span>Next.js · React · TypeScript</span>
          <span>Travel domain is provisional</span>
        </footer>
      </div>
  )
}

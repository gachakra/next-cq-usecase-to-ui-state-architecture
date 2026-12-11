import type { ReactNode } from 'react'
import { ToastContainer } from 'react-toastify'
import { toastContainerOptions } from '@/ui/support/feedback/toastContainerOptions'
import { Header } from './Header'
import styles from './Shell.module.css'

/**
 * Michi 全体で共有する Header / 通知領域 / Footer を構成する。
 * Route Entry と metadata は App Router の layout が所有し、
 * ページ固有の Provider や取得状態はこの Shell へ持ち込まない。
 */
export function Shell({ children, navigation }: {
  children: ReactNode
  navigation: ReactNode
}) {
  return (
      <div className={styles.shell}>
        <Header navigation={navigation}/>
        <ToastContainer {...toastContainerOptions}/>
        {children}
        <footer className={styles.footer} lang="en">
          <span>Next.js · React · TypeScript</span>
          <span>Travel domain is provisional</span>
        </footer>
      </div>
  )
}

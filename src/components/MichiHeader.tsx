import Link from 'next/link'
import styles from './michi-shell.module.css'

export function MichiHeader({
  currentPage,
  travelPlansHref = '/travel-plans',
}: {
  currentPage: 'home' | 'travel-plans'
  travelPlansHref?: string
}) {

  return (
      <header className={styles.header}>
        <Link className={styles.brand} href="/">
          <span className={styles.brandMark} aria-hidden="true">路</span>
          <span><strong>Michi</strong><small>TRAVEL NOTES</small></span>
        </Link>
        <nav className={styles.nav} aria-label="メインナビゲーション">
          <Link href="/" aria-current={currentPage === 'home' ? 'page' : undefined}>
            ホーム
          </Link>
          <Link
              href={travelPlansHref}
              aria-current={currentPage === 'travel-plans' ? 'page' : undefined}
          >
            旅行プラン一覧
          </Link>
          <Link href="/places" prefetch={false}>場所の一覧</Link>
        </nav>
      </header>
  )
}

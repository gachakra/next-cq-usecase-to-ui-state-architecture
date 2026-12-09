import Link from 'next/link'
import styles from './Shell.module.css'

/**
 * 公開 pathname に対応する現在地を描画する。
 * URL の取得方法や環境、Rewrite の構成は呼び出し側が所有する。
 */
export function NavigationLinks({ pathname }: { pathname: string }) {
  return (
      <nav className={styles.nav} aria-label="メインナビゲーション">
        <Link href="/" aria-current={pathname === '/' ? 'page' : undefined}>
          ホーム
        </Link>
        <Link href="/travel-plans" aria-current={pathname === '/travel-plans'
                ? 'page'
                : pathname === '/travel-plans/new' ? 'location' : undefined}>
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
  )
}

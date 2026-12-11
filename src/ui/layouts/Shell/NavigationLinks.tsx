import Link from 'next/link'
import { RoutePath } from '@/ui/support/navigation/RoutePath'
import styles from './Shell.module.css'

/**
 * 公開 pathname に対応する現在地を描画する。
 * URL の取得方法や環境、Rewrite の構成は呼び出し側が所有する。
 */
export function NavigationLinks({ pathname }: { pathname: string }) {
  return (
      <nav className={styles.nav} aria-label="メインナビゲーション">
        <Link href={RoutePath.Home} aria-current={pathname === RoutePath.Home ? 'page' : undefined}>
          ホーム
        </Link>
        <Link href={RoutePath.TravelPlanList} aria-current={pathname === RoutePath.TravelPlanList
                ? 'page'
                : pathname.startsWith(RoutePath.TravelPlanList + '/') ? 'location' : undefined}>
          旅行プラン一覧
        </Link>
        <Link
            href={RoutePath.PlaceList}
            aria-current={pathname === RoutePath.PlaceList ? 'page' : undefined}
            prefetch={false}
        >
          場所の一覧
        </Link>
      </nav>
  )
}

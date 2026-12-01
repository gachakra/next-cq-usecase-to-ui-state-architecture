'use client'

import { usePathname } from 'next/navigation'
import { NavigationLinks } from './NavigationLinks'

/**
 * 通常ルートの現在地を Next Router から導出する。
 * 初回 HTML でも現在地を表示し、遷移時は Router の更新に追従する。
 */
export function Navigation() {
  const pathname = usePathname()

  return <NavigationLinks pathname={pathname}/>
}

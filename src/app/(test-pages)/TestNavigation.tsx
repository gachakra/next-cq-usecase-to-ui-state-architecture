'use client'

import { usePathname } from 'next/navigation'
import { NavigationLinks } from '@/ui/layouts/Shell/NavigationLinks'
import { toPublicTravelPlanPathname } from './travelPlanTestRoutes'

/**
 * Test Page の内部 pathname を公開 URL に揃える開発専用 Adapter。
 * SSR と hydration で同じ公開 Route を指すように正規化する。
 * Link の描画は通常 UI を再利用し、test Query は引き継がない。
 */
export function TestNavigation() {


  /* ===== View Model / Derived State ===== */

  const pathname = toPublicTravelPlanPathname(usePathname())


  /* ===== Render ===== */

  return <NavigationLinks pathname={pathname}/>
}

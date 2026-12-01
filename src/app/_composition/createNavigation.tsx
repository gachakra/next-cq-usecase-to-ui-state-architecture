import 'server-only'

import type { ReactNode } from 'react'
import { Navigation } from '@/ui/layouts/MichiShell/Navigation'

/**
 * Application の Composition Root で Navigation の実装を選択する。
 * 開発用の Rewrite Adapter は開発環境だけで読み込む。
 * UI には生成済みの ReactNode を渡し、環境判定を持ち込まない。
 */
export async function createNavigation(): Promise<ReactNode> {
  if (process.env.NODE_ENV === 'development') {
    const { TestNavigation } = await import('../(test-pages)/TestNavigation')
    return <TestNavigation/>
  }

  return <Navigation/>
}

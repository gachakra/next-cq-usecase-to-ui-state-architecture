import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Shell } from '@/ui/layouts/Shell/Shell'
import { createNavigation } from './_composition/createNavigation'
import './globals.css'

const brandName = 'Michi #next'

export const metadata: Metadata = {
  title: {
    default: `${brandName} — Travel plan prototype`,
    template: `%s — ${brandName}`,
  },
  description: `${brandName} — Architecture prototype`,
}

export default async function RootLayout({ children }: { children: ReactNode }) {


  /* ===== Dependencies ===== */

  const navigation = await createNavigation()


  /* ===== Render ===== */

  return (
      <html lang="ja">
        <body>
          <Shell navigation={navigation}>{children}</Shell>
        </body>
      </html>
  )
}

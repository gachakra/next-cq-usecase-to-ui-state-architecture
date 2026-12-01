import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { MichiShell } from '@/ui/layouts/MichiShell/MichiShell'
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
  const navigation = await createNavigation()

  return (
      <html lang="ja">
        <body>
          <MichiShell navigation={navigation}>{children}</MichiShell>
        </body>
      </html>
  )
}

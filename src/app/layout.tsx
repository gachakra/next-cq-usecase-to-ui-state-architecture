import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { MichiShell } from '@/ui/layouts/MichiShell/MichiShell'
import './globals.css'

const brandName = 'Michi #next'

export const metadata: Metadata = {
  title: {
    default: `${brandName} — Travel plan prototype`,
    template: `%s — ${brandName}`,
  },
  description: `${brandName} — Architecture prototype`,
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
      <html lang="ja">
        <body>
          <MichiShell>{children}</MichiShell>
        </body>
      </html>
  )
}

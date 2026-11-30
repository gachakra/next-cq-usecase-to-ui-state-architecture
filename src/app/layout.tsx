import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { ToastContainer } from 'react-toastify'
import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'
import { applicationToastContainerOptions } from '@/ui/support/feedback/applicationToastContainerOptions'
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
          <div className={shellStyles.shell}>
            <MichiHeader/>
            <ToastContainer {...applicationToastContainerOptions}/>
            {children}
            <footer className={shellStyles.footer} lang="en">
              <span>Next.js · React · TypeScript</span>
              <span>Travel domain is provisional</span>
            </footer>
          </div>
        </body>
      </html>
  )
}

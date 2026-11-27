import type { ReactNode } from 'react'
import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'

export function HomeJourneyShell({ children }: { children: ReactNode }) {
  return (
      <div className={shellStyles.shell}>
        <MichiHeader currentPage="home"/>
        {children}
      </div>
  )
}

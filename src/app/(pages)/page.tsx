import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'
import { HomeJourney } from '@/features/travel-plans/HomeJourney'
import { isPlanListPreviewScenario } from '@/features/travel-plans/planListPreviewScenario'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>
}) {
  const development = process.env.NODE_ENV === 'development'
  const preview = development ? (await searchParams).preview : undefined
  const scenario = isPlanListPreviewScenario(preview) ? preview : 'normal'

  return (
      <div className={shellStyles.shell}>
        <MichiHeader
            currentPage="home"
        />
        <HomeJourney
            key={scenario}
            scenario={development ? scenario : null}
        />
      </div>
  )
}

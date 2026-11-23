import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'
import { HomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourney'
import { HomeJourneyPreview } from '@/dev/travel-plan-preview/composition/HomeJourneyPreview'
import { isPlanListPreviewScenario } from '@/dev/travel-plan-preview/planListPreviewScenario'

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
        {development
            ? <HomeJourneyPreview key={scenario} scenario={scenario}/>
            : <HomeJourney/>}
      </div>
  )
}

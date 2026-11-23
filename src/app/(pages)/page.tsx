import { HomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/HomeJourney/HomeJourney'
import { HomeJourneyFromHttp } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/HomeJourneyFromHttp'
import { HomeJourneyShell } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourneyShell'

export default function HomePage() {
  const development = process.env.NODE_ENV === 'development'

  return (
      <HomeJourneyShell>
        {development ? <HomeJourneyFromHttp/> : <HomeJourney/>}
      </HomeJourneyShell>
  )
}

import { HomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/HomeJourney/HomeJourney'
import { HomeJourneyShell } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourneyShell'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'

export default function HomePage() {
  return (
      <HomeJourneyShell>
        <TravelPlanHttpApiProvider>
          <HomeJourney/>
        </TravelPlanHttpApiProvider>
      </HomeJourneyShell>
  )
}

import { HomeJourney } from '@/ui/components/TravelPlan/HomeJourney/HomeJourney'
import { HomeJourneyShell } from '@/ui/components/TravelPlan/HomeJourney/HomeJourneyShell'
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

import { HomeJourney, UnavailableHomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/HomeJourney/HomeJourney'
import { HomeJourneyShell } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourneyShell'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'

export default function HomePage() {
  const journey = process.env.NODE_ENV === 'development'
      ? (
          <TravelPlanHttpApiProvider>
            <HomeJourney/>
          </TravelPlanHttpApiProvider>
      )
      : <UnavailableHomeJourney/>

  return <HomeJourneyShell>{journey}</HomeJourneyShell>
}

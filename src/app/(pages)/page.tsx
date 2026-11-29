import { HomeJourney } from '@/ui/components/TravelPlan/HomeJourney/HomeJourney'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'

export default function HomePage() {
  return (
      <TravelPlanHttpApiProvider>
        <HomeJourney/>
      </TravelPlanHttpApiProvider>
  )
}

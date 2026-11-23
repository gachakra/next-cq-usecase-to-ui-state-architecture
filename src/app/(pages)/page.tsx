import { MichiHeader } from '@/components/MichiHeader'
import shellStyles from '@/components/michi-shell.module.css'
import { HomeJourneyFromHttp } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/HomeJourneyFromHttp'
import { HomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourney'

export default function HomePage() {
  const development = process.env.NODE_ENV === 'development'

  return (
      <div className={shellStyles.shell}>
        <MichiHeader currentPage="home"/>
        {development ? <HomeJourneyFromHttp/> : <HomeJourney/>}
      </div>
  )
}

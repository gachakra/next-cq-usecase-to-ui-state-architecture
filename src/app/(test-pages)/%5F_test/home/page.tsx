import { notFound } from 'next/navigation'
import { HomeJourney } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/HomeJourney/HomeJourney'
import { HomeJourneyShell } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourneyShell'
import { requireTravelPlanTestCase } from '../../requireTravelPlanTestCase'

export default async function HomeTestPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string | string[] }>
}) {
  if (process.env.NODE_ENV === 'development') {
    const testCase = await requireTravelPlanTestCase('/', (await searchParams).test)
    const { TravelPlanFakeDataSourceProvider } = await import(
        '@/contexts/TravelPlanner/kernel/TravelPlan/providers/testing/TravelPlanFakeDataSourceProvider')

    return (
        <HomeJourneyShell>
          <TravelPlanFakeDataSourceProvider key={testCase} testCase={testCase}>
            <HomeJourney/>
          </TravelPlanFakeDataSourceProvider>
        </HomeJourneyShell>
    )
  }

  notFound()
}

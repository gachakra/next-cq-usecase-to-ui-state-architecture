import { notFound } from 'next/navigation'
import { HomeJourneyShell } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/HomeJourneyShell'
import { requireTravelPlanTestCase } from '../../requireTravelPlanTestCase'

export default async function HomeTestPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string | string[] }>
}) {
  if (process.env.NODE_ENV === 'development') {
    const testCase = await requireTravelPlanTestCase('/', (await searchParams).test)
    const { HomeJourneyFromFake } = await import(
        '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/testing/HomeJourneyFromFake')

    return (
        <HomeJourneyShell>
          <HomeJourneyFromFake key={testCase} testCase={testCase}/>
        </HomeJourneyShell>
    )
  }

  notFound()
}

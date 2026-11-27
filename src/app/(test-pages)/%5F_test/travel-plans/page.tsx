import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PlanList } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/PlanList/PlanList'
import { requireTravelPlanTestCase } from '../../requireTravelPlanTestCase'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default async function TravelPlansTestPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string | string[] }>
}) {
  if (process.env.NODE_ENV === 'development') {
    const testCase = await requireTravelPlanTestCase('/travel-plans', (await searchParams).test)
    const { TravelPlanFakeDataSourceProvider } = await import(
        '@/contexts/TravelPlanner/kernel/TravelPlan/providers/testing/TravelPlanFakeDataSourceProvider')

    return (
        <TravelPlanFakeDataSourceProvider key={testCase} testCase={testCase}>
          <PlanList currentHref={`/travel-plans?test=${testCase}`}/>
        </TravelPlanFakeDataSourceProvider>
    )
  }

  notFound()
}

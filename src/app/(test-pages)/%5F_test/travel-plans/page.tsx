import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireTravelPlanTestCase } from '../../requireTravelPlanTestCase'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default async function TravelPlansTestPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string | string[] }>
}) {
  if (process.env.NODE_ENV === 'development') {
    const testCase = await requireTravelPlanTestCase('/travel-plans', (await searchParams).test)
    const { PlanListFromFake } = await import(
        '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/testing/PlanListFromFake')

    return <PlanListFromFake key={testCase} testCase={testCase}/>
  }

  notFound()
}

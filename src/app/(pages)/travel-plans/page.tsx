import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PlanList } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/PlanList/PlanList'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default function TravelPlansPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound()
  }

  return (
      <TravelPlanHttpApiProvider>
        <PlanList currentHref="/travel-plans"/>
      </TravelPlanHttpApiProvider>
  )
}

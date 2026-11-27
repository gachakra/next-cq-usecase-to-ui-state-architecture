import type { Metadata } from 'next'
import { PlanList } from '@/ui/components/TravelPlan/PlanList/PlanList'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default function TravelPlansPage() {
  return (
      <TravelPlanHttpApiProvider>
        <PlanList currentHref="/travel-plans"/>
      </TravelPlanHttpApiProvider>
  )
}

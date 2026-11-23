import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PlanListFromHttp } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/composition/PlanListFromHttp'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default function TravelPlansPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound()
  }

  return <PlanListFromHttp/>
}

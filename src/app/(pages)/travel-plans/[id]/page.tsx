import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'
import { PlanDetail } from '@/ui/components/TravelPlan/PlanDetail/PlanDetail'

export const metadata: Metadata = { title: '旅行プラン詳細' }

/** 形式不正は取得失敗ではない。正しい ID の存在確認は Detail Query に委ねる。 */
export default async function TravelPlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!TravelPlanId.isValid(id)) {
    notFound()
  }

  return (
      <TravelPlanHttpApiProvider>
        <PlanDetail id={id}/>
      </TravelPlanHttpApiProvider>
  )
}

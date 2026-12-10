import type { Metadata } from 'next'
import { TravelPlanHttpApiProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanHttpApiProvider'
import { PlanCreate } from '@/ui/components/TravelPlan/PlanCreate/PlanCreate'
import { readDestinationRegionQuery } from '@/ui/support/navigation/readDestinationRegionQuery'

export const metadata: Metadata = { title: '旅行プランを作成' }

/**
 * 初回 URL の地域選択を Server で解釈し、具象 Repository を route scope に構成する。
 * Client の未保存編集を URL と継続同期しない。
 */
export default async function TravelPlanCreatePage({ searchParams }: {
  searchParams: Promise<{ region?: string | string[] }>
}) {


  /* ===== Inputs ===== */

  const query = await searchParams
  const initialRegionIds = readDestinationRegionQuery(query.region)


  /* ===== Render ===== */

  return (
      <TravelPlanHttpApiProvider>
        <PlanCreate initialRegionIds={initialRegionIds}/>
      </TravelPlanHttpApiProvider>
  )
}

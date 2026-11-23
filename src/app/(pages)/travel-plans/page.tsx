import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PlanListPreview } from '@/dev/travel-plan-preview/composition/PlanListPreview'
import { isPlanListPreviewScenario } from '@/dev/travel-plan-preview/planListPreviewScenario'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default async function TravelPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>
}) {

  if (process.env.NODE_ENV !== 'development') {
    notFound()
  }

  const { preview } = await searchParams
  const scenario = preview ?? 'normal'
  if (!isPlanListPreviewScenario(scenario)) {
    notFound()
  }

  const currentHref = preview === undefined
      ? '/travel-plans'
      : `/travel-plans?preview=${scenario}`

  return <PlanListPreview
      key={scenario}
      scenario={scenario}
      currentHref={currentHref}
  />
}

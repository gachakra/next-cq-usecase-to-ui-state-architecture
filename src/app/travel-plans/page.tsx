import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PlanListPreview } from './plan-list-preview'
import { isPlanListPreviewScenario } from './planListPreviewScenario'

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
  if (!isPlanListPreviewScenario(preview)) {
    notFound()
  }

  return <PlanListPreview key={preview} scenario={preview} />
}

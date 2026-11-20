import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { PlanListItem } from './plan-list'
import { PlanListPreview } from './plan-list-preview'

export const metadata: Metadata = { title: '旅行プラン一覧 — Michi' }

export default async function TravelPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>
}) {
  if (process.env.NODE_ENV !== 'development') notFound()

  const { preview } = await searchParams
  if (preview !== 'normal' && preview !== 'empty' && preview !== 'error' && preview !== 'refresh-error') {
    notFound()
  }

  const { plans: samples } = await import('../../../docs/ui-reference/plan-list/fixtures/sample-plans.json')
  const plans: PlanListItem[] = samples.map((sample) => ({
    id: sample.referenceId,
    title: sample.title,
    ready: sample.status === '準備完了',
    startDate: sample.startDate,
    endDate: sample.endDate,
    regions: sample.regions,
    visitNames: sample.visitNames,
  }))

  return <PlanListPreview key={preview} scenario={preview} plans={plans} />
}

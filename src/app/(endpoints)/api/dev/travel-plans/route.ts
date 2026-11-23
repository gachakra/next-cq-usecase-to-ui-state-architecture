import { setTimeout } from 'node:timers/promises'
import type { TravelPlanSummary } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/TravelPlanSummary'
import { isPlanListPreviewScenario } from '@/dev/travel-plan-preview/planListPreviewScenario'

const headers = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return new Response(null, { status: 404, headers })
  }

  const params = new URL(request.url).searchParams
  const scenarios = params.getAll('scenario')
  const attempts = params.getAll('attempt')
  const scenario = scenarios[0]
  const attempt = Number(attempts[0])

  if (scenarios.length !== 1
      || !isPlanListPreviewScenario(scenario)
      || attempts.length !== 1
      || !/^[1-9]\d*$/.test(attempts[0])
      || !Number.isSafeInteger(attempt)) {

    return Response
        .json(
            { message: 'Invalid plan list preview request' },
            { status: 400, headers }
        )
  }

  // 応答までの待機時間を設け、初回読込中と更新中の挙動を確認できるようにする。
  try {
    await setTimeout(900, undefined, { signal: request.signal })
  }
  catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 204, headers })
    }
    throw error
  }

  const failsInitially = scenario === 'error' && attempt === 1
  const failsOnRefresh = scenario === 'refresh-error' && (attempt === 2 || attempt === 3)

  if (failsInitially || failsOnRefresh) {
    return Response.json({ message: 'Plan list preview unavailable' }, { status: 503, headers })
  }

  if (scenario === 'empty') {
    return Response.json([], { headers })
  }

  const { plans: samples } = await import('../../../../../../docs/ui-reference/plan-list/fixtures/sample-plans.json')
  const plans: TravelPlanSummary[] = samples.map((sample) => ({
    id:         sample.referenceId,
    title:      sample.title,
    ready:      sample.status === '準備完了',
    startDate:  sample.startDate,
    endDate:    sample.endDate,
    regions:    sample.regions,
    visitNames: sample.visitNames,
  }))

  return Response.json(plans, { headers })
}

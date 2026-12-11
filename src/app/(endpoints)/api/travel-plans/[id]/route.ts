import { setTimeout } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { TravelPlanIdSchema } from '@/server/contexts/TravelPlanner/http/schemas/TravelPlanIdSchema'
import { TravelPlanResponseSchema } from '@/server/contexts/TravelPlanner/http/schemas/TravelPlanResponseSchema'
import { travelPlanStore } from '@/server/contexts/TravelPlanner/persistence/TravelPlanStore'
import { findTravelPlanFixture } from '@/server/fixtures/travel-plans/travelPlanFixtures'

/**
 * ID に対応する基本情報だけを返す。形式不正と対象なしを区別し、
 * List / Create と同じ保存元を参照する。内部の原因や入力値を応答へ出さない。
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const traceId = randomUUID()
  const headers = { 'Cache-Control': 'no-store', 'x-trace-id': traceId }

  function failure(status: number, code: string, message: string) {
    return Response.json({ code, message, traceId }, { status, headers })
  }

  const { id } = await params
  if (!TravelPlanIdSchema.safeParse(id).success || new URL(request.url).searchParams.size > 0) {
    return failure(400, 'INVALID_TRAVEL_PLAN_FIND_REQUEST', 'The travel plan request is invalid.')
  }

  try {
    // List と同じサンプル取得時間。中断済みの取得結果は返さない。
    await setTimeout(900, undefined, { signal: request.signal })
    const plan = findTravelPlanFixture(id) ?? travelPlanStore.find(id)
    if (plan === undefined) {
      return failure(404, 'TRAVEL_PLAN_NOT_FOUND', 'The requested travel plan does not exist.')
    }
    return Response.json(TravelPlanResponseSchema.parse(plan), { headers })
  }
  catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 204, headers })
    }
    console.error('Travel plan find failed.', { traceId, errorName: error instanceof Error ? error.name : 'Unknown' })
    return failure(500, 'TRAVEL_PLAN_FIND_FAILED', 'The travel plan could not be read.')
  }
}

import { setTimeout } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { TravelPlanCreateRequestSchema } from '@/server/contexts/TravelPlanner/http/schemas/TravelPlanCreateRequestSchema'
import { travelPlanStore } from '@/server/contexts/TravelPlanner/persistence/TravelPlanStore'
import { projectTravelPlanSummary } from '@/server/contexts/TravelPlanner/http/projectTravelPlanSummary'
import { readTravelPlanCreateBody } from '@/server/contexts/TravelPlanner/http/readTravelPlanCreateBody'
import { travelPlanFixtures } from '@/server/fixtures/travel-plans/travelPlanFixtures'

const headers = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.size > 0) {
    return Response.json({ message: 'Unexpected travel plan list query parameters' }, { status: 400, headers })
  }

  // サンプル取得中の初回読込と更新を確認できるよう、応答まで待機する。
  try {
    await setTimeout(900, undefined, { signal: request.signal })
  }
  catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 204, headers })
    }
    throw error
  }

  return Response.json([
    ...travelPlanFixtures,
    ...travelPlanStore.list().map(projectTravelPlanSummary),
  ], { headers })
}

/**
 * Server の authoritative ingress を通した後でのみ保存する。
 * trace は Server 発行の相関 ID。内部 Error/stack や入力値を応答へ露出しない。
 */
export async function POST(request: Request) {
  const traceId = randomUUID()
  const responseHeaders = { ...headers, 'x-trace-id': traceId }

  function failure(status: number, code: string, message: string) {
    return Response.json({ code, message, traceId }, { status, headers: responseHeaders })
  }

  if (new URL(request.url).searchParams.size > 0) {
    return failure(400, 'INVALID_TRAVEL_PLAN_COLLECTION_REQUEST', 'Unexpected travel plan query parameters.')
  }

  const body = await readTravelPlanCreateBody(request)
  if (body.status === 'too-large') {
    return failure(413, 'TRAVEL_PLAN_REQUEST_TOO_LARGE', 'The travel plan request is too large.')
  }
  if (body.status === 'invalid') {
    return failure(400, 'INVALID_JSON', 'The request body is not valid JSON.')
  }
  const parsed = TravelPlanCreateRequestSchema.safeParse(body.value)
  if (!parsed.success) {
    return failure(422, 'INVALID_TRAVEL_PLAN_CREATE_REQUEST', 'The travel plan creation request is invalid.')
  }

  try {
    const created = travelPlanStore.create(parsed.data)
    if (created === undefined) {
      return failure(503, 'TRAVEL_PLAN_SAMPLE_CAPACITY', 'The sample travel plan service is at capacity.')
    }
    return Response.json(created, { status: 201, headers: responseHeaders })
  }
  catch (error) {
    // Server 側だけで原因を記録。body や schema issue の入力値は出力しない。
    console.error('Travel plan creation failed.', { traceId, errorName: error instanceof Error ? error.name : 'Unknown' })
    return failure(500, 'TRAVEL_PLAN_CREATE_FAILED', 'The travel plan could not be created.')
  }
}

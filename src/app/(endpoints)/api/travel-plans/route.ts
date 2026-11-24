import { setTimeout } from 'node:timers/promises'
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

  return Response.json(travelPlanFixtures, { headers })
}

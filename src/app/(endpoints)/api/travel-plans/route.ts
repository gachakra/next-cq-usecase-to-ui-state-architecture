import { setTimeout } from 'node:timers/promises'

const headers = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return new Response(null, { status: 404, headers })
  }

  if (new URL(request.url).searchParams.size > 0) {
    return Response.json({ message: 'Unexpected travel plan list query parameters' }, { status: 400, headers })
  }

  // 通常取得でも、初回読込と更新の表示を開発時に確認できるようにする。
  try {
    await setTimeout(900, undefined, { signal: request.signal })
  }
  catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 204, headers })
    }
    throw error
  }

  const { travelPlanFixtures } = await import('@/server/fixtures/travel-plans/travelPlanFixtures')
  return Response.json(travelPlanFixtures, { headers })
}

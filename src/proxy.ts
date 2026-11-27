import { type NextRequest, NextResponse } from 'next/server'
import { travelPlanTestPaths, travelPlanTestRouteHeader } from './app/(test-pages)/travelPlanTestRoutes'

export function proxy(request: NextRequest) {
  // Proxy の matcher はエンコード前後のパスに対して評価される。
  let pathname: string
  try {
    pathname = decodeURIComponent(request.nextUrl.pathname)
  }
  catch {
    return new NextResponse(null, { status: 404 })
  }

  if (pathname !== '/' && pathname !== '/travel-plans') {
    return new NextResponse(null, { status: 404 })
  }

  if (process.env.NODE_ENV !== 'development' || !request.nextUrl.searchParams.has('test')) {
    return NextResponse.next()
  }

  // NextURL はループバックを localhost に正規化するため、書き換え先には元の URL を使う。
  const target = new URL(request.url)
  target.pathname = travelPlanTestPaths[pathname]

  const headers = new Headers(request.headers)
  headers.set(travelPlanTestRouteHeader, pathname)
  return NextResponse.rewrite(target, { request: { headers } })
}

export const config = { matcher: ['/', '/travel-plans', '/__test/:path*'] }

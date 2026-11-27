import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

const route = new URL('../src/app/(endpoints)/api/travel-plans/route.ts', import.meta.url)
const fixture = new URL('../src/server/fixtures/travel-plans/travelPlanFixtures.ts', import.meta.url)

// サーバー上の実行を再現するため、Next のパス別名と server-only の解決先を設定する。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === route.href && specifier === '@/server/fixtures/travel-plans/travelPlanFixtures') {
      return nextResolve(fixture.href, context)
    }
    if (context.parentURL === fixture.href && specifier === 'server-only') {
      return nextResolve('next/dist/compiled/server-only/empty.js', context)
    }
    return nextResolve(specifier, context)
  },
})
const { GET } = await import(route.href)
resolver.deregister()

const endpoint = 'http://localhost/api/travel-plans'

test('通常 API は開発・本番の両方で同じ公開サンプルを返す', async () => {
  const previousMode = process.env.NODE_ENV
  try {
    process.env.NODE_ENV = 'development'
    const development = await GET(new Request(endpoint))
    process.env.NODE_ENV = 'production'
    const production = await GET(new Request(endpoint))

    for (const response of [development, production]) {
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'no-store')
    }

    const plans = await development.json()
    assert.deepEqual(await production.json(), plans)
    assert.deepEqual(plans.map(({ id }) => id), [
      'sample-naoshima', 'sample-kyoto', 'sample-hokkaido', 'sample-kanazawa', 'sample-okinawa',
    ])
  }
  finally {
    if (previousMode === undefined) {
      delete process.env.NODE_ENV
    }
    else {
      process.env.NODE_ENV = previousMode
    }
  }
})

test('通常 API は旧制御クエリを拒否し、待機中の中断でサンプルを返さない', async () => {
  const unexpected = await GET(new Request(`${endpoint}?scenario=normal&attempt=1`))
  assert.equal(unexpected.status, 400)

  const controller = new AbortController()
  const pending = GET(new Request(endpoint, { signal: controller.signal }))
  controller.abort()
  const aborted = await pending
  assert.equal(aborted.status, 204)
  assert.equal(await aborted.text(), '')
})

import assert from 'node:assert/strict'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'
import { test } from 'node:test'

const route = new URL('../src/app/(endpoints)/api/travel-plans/route.ts', import.meta.url)
const resolver = registerApplicationModules({ server: true })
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
      '019a0000-0000-7000-8000-000000000001',
      '019a0000-0000-7000-8000-000000000002',
      '019a0000-0000-7000-8000-000000000003',
      '019a0000-0000-7000-8000-000000000004',
      '019a0000-0000-7000-8000-000000000005',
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

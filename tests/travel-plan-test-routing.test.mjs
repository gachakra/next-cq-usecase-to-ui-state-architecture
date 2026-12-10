import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { toPublicTravelPlanPathname, travelPlanTestPaths } from '../src/app/(test-pages)/travelPlanTestRoutes.ts'
import { RoutePath } from '../src/ui/support/navigation/RoutePath.ts'
import { isTravelPlanTestCase } from '../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/testing/TravelPlanTestCase.ts'

const proxyModule = new URL('../src/proxy.ts', import.meta.url)
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === proxyModule.href) {
      if (specifier === 'next/server') {
        return nextResolve('next/server.js', context)
      }
      if (specifier.startsWith('./')) {
        return nextResolve(`${specifier}.ts`, context)
      }
    }
    return nextResolve(specifier, context)
  },
})
const { proxy } = await import(proxyModule.href)
resolver.deregister()

test('Proxy は開発時に公開 URL を維持したまま test Query を内部ページへ渡す', () => {
  const previousMode = process.env.NODE_ENV
  try {
    process.env.NODE_ENV = 'development'
    for (const [publicPath, destination] of [
      ['/?test=empty', '/__test/home?test=empty'],
      ['/travel-plans?test=initial-error', '/__test/travel-plans?test=initial-error'],
      ['/travel-plans?test=&test=empty', '/__test/travel-plans?test=&test=empty'],
    ]) {
      const request = new NextRequest(`http://localhost${publicPath}`)
      const response = proxy(request)
      assert.equal(response.headers.get('x-middleware-rewrite'), `http://localhost${destination}`)
      assert.equal(response.headers.get('location'), null)
      assert.equal(request.url, `http://localhost${publicPath}`)
    }

    const normal = proxy(new NextRequest('http://localhost/?preview=empty'))
    assert.equal(normal.headers.get('x-middleware-rewrite'), null)

    for (const pathname of ['/__test/home', '/%5F_test/home', '/_%5ftest/home', '/%5F%5F%74est/home']) {
      const direct = new NextRequest(`http://localhost${pathname}?test=empty`, {
        headers: { 'x-michi-travel-plan-test-route': '/' },
      })
      assert.equal(proxy(direct).status, 404)
    }

    process.env.NODE_ENV = 'production'
    for (const pathname of ['/', '/travel-plans']) {
      const production = proxy(new NextRequest(`http://localhost${pathname}?test=empty`))
      assert.equal(production.headers.get('x-middleware-rewrite'), null)
      assert.equal(production.headers.get('x-middleware-next'), '1')
    }
    for (const pathname of ['/__test/home', '/__test/travel-plans']) {
      const direct = proxy(new NextRequest(`http://localhost${pathname}?test=empty`))
      assert.equal(direct.status, 404)
    }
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

test('Test Case は単一の定義済み ID のみ有効とする', () => {
  for (const valid of ['empty', 'initial-error', 'refresh-error']) {
    assert.equal(isTravelPlanTestCase(valid), true)
  }
  for (const invalid of [undefined, '', 'unknown', 'normal', ['empty'], ['empty', 'empty']]) {
    assert.equal(isTravelPlanTestCase(invalid), false)
  }
})

test('Test Navigation は公開 URL と内部 Rewrite 先から同じ現在地を導出する', () => {
  for (const [pathname, expected] of [
    ['/', '/'],
    ['/__test/home', '/'],
    ['/travel-plans', '/travel-plans'],
    ['/__test/travel-plans', '/travel-plans'],
    ['/places', '/places'],
    ['/other', '/other'],
  ]) {
    assert.equal(toPublicTravelPlanPathname(pathname), expected)
  }
})

test('公開 RoutePath と Test Harness の公開 pathname は一致する', () => {
  assert.deepEqual(Object.keys(travelPlanTestPaths), [RoutePath.Home, RoutePath.TravelPlanList])
  assert.equal(toPublicTravelPlanPathname('/__test/home'), RoutePath.Home)
  assert.equal(toPublicTravelPlanPathname('/__test/travel-plans'), RoutePath.TravelPlanList)
})

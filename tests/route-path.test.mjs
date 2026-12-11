import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RoutePath } from '../src/ui/support/navigation/RoutePath.ts'

test('公開 URL と詳細への path segment の encoding を維持する', () => {
  assert.equal(RoutePath.Home, '/')
  assert.equal(RoutePath.TravelPlanList, '/travel-plans')
  assert.equal(RoutePath.TravelPlanCreate, '/travel-plans/new')
  assert.equal(RoutePath.PlaceList, '/places')
  assert.equal(RoutePath.travelPlanDetail('sample-kyoto'), '/travel-plans/sample-kyoto')
  assert.equal(RoutePath.travelPlanDetail('a/b?c#d'), '/travel-plans/a%2Fb%3Fc%23d')
})

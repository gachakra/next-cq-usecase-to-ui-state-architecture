import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { planCover } from '../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/components/PlanCard/planCover.ts'

const fixture = JSON.parse(await readFile(
  new URL('../docs/ui-reference/plan-list/fixtures/place-illustrations.json', import.meta.url),
  'utf8',
))

test('plan covers use the first illustrated visit and fall back when none are assigned', async () => {
  for (const { case: description, visitNames, expectedCoverAsset } of fixture.scenarios) {
    assert.equal(planCover(visitNames), expectedCoverAsset, description)
  }

  for (const [place, asset] of Object.entries(fixture.assigned)) {
    assert.equal(planCover([place]), asset, place)
  }

  const assets = new Set([...Object.values(fixture.assigned), fixture.fallback])
  for (const asset of assets) {
    await access(new URL(`../public/plan-list/${asset}`, import.meta.url))
  }
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules()
const { japanCalendarDate, selectHomeJourneyPlans } = await import('../src/ui/components/TravelPlan/HomeJourney/selectHomeJourneyPlans.ts')
resolver.deregister()

function plan(id, startDate, endDate) {
  return { id, title: id, startDate, endDate, ready: false, regions: [], visitNames: [] }
}

test('日本時間の午前0時に表示対象が切り替わる', () => {
  const plans = [plan('same-day', '2026-10-12', '2026-10-12')]
  const beforeStart = japanCalendarDate(new Date('2026-10-11T14:59:59.999Z'))
  const atStart = japanCalendarDate(new Date('2026-10-11T15:00:00.000Z'))
  const atEnd = japanCalendarDate(new Date('2026-10-12T14:59:59.999Z'))
  const nextDay = japanCalendarDate(new Date('2026-10-12T15:00:00.000Z'))

  assert.deepEqual([beforeStart, atStart, atEnd, nextDay], [
    '2026-10-11', '2026-10-12', '2026-10-12', '2026-10-13',
  ])
  assert.deepEqual(selectHomeJourneyPlans(plans, beforeStart), plans)
  assert.deepEqual(selectHomeJourneyPlans(plans, atStart), plans)
  assert.deepEqual(selectHomeJourneyPlans(plans, atEnd), plans)
  assert.deepEqual(selectHomeJourneyPlans(plans, nextDay), [])
})

test('旅行中のプランを終了日順、同日は取得順で最大3件表示する', () => {
  const plans = Object.freeze([
    plan('upcoming', '2026-11-01', '2026-11-03'),
    plan('later-end', '2026-10-11', '2026-10-14'),
    plan('first-tie', '2026-10-12', '2026-10-13'),
    plan('ended', '2026-10-09', '2026-10-11'),
    plan('ends-today', '2026-10-11', '2026-10-12'),
    plan('second-tie', '2026-10-10', '2026-10-13'),
  ])

  assert.deepEqual(selectHomeJourneyPlans(plans, '2026-10-12').map(({ id }) => id), [
    'ends-today', 'first-tie', 'second-tie',
  ])
})

test('出発前のプランの取得順を保持し、旅行中の後に表示する', () => {
  const plans = [
    plan('upcoming-first', '2027-01-12', '2027-01-14'),
    plan('upcoming-second', '2026-11-01', '2026-11-03'),
    plan('ongoing', '2026-10-11', '2026-10-13'),
    plan('upcoming-third', '2026-10-13', '2026-10-14'),
  ]

  assert.deepEqual(selectHomeJourneyPlans(plans, '2026-10-12').map(({ id }) => id), [
    'ongoing', 'upcoming-first', 'upcoming-second',
  ])
  assert.deepEqual(selectHomeJourneyPlans([], '2026-10-12'), [])
})

test('製品参照の固定日で通常表示と対象なしを再現する', async () => {
  const fixtureDirectory = new URL('../docs/ui-reference/home-journey/fixtures/', import.meta.url)
  const [samples, scenarios] = await Promise.all(
    ['sample-plans.json', 'scenarios.json'].map(async (name) =>
      JSON.parse(await readFile(new URL(name, fixtureDirectory), 'utf8'))
    ),
  )
  const plans = samples.plans.map(({ referenceId, startDate, endDate }) => plan(
    referenceId, startDate, endDate,
  ))

  for (const { today, expectedPlanIds } of scenarios.cases.filter(
    ({ state }) => state === 'normal' || state === 'no-eligible',
  )) {
    assert.deepEqual(selectHomeJourneyPlans(plans, today).map(({ id }) => id), expectedPlanIds)
  }
})

test('帰着日未定は期間内の候補になり、帰着日確定の期間内 plan の後に取得順で並ぶ', () => {
  const plans = [
    plan('unknown-first', '2026-10-01', undefined),
    plan('upcoming', '2026-11-01', undefined),
    plan('known', '2026-10-11', '2026-10-14'),
    plan('unknown-second', '2026-10-12', undefined),
  ]
  assert.deepEqual(selectHomeJourneyPlans(plans, '2026-10-12').map(({ id }) => id), [
    'known', 'unknown-first', 'unknown-second',
  ])
  assert.deepEqual(selectHomeJourneyPlans([plans[1]], '2026-10-12'), [plans[1]])
})

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

const sourceRoot = new URL('../src/', import.meta.url)
// React や Next に依存しない Form / Draft は native TypeScript で検証する。
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href)) {
      const base = specifier.startsWith('@/')
          ? new URL(specifier.slice(2), sourceRoot)
          : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : undefined
      if (base) {
        const target = new URL(base.href + '.ts')
        if (existsSync(target)) {
          return nextResolve(target.href, context)
        }
      }
    }
    return nextResolve(specifier, context)
  },
})

const { PlanEditDraft } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanEditDraft.ts')
const { TravelPlanContentForm } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm.ts')
resolver.deregister()

const plan = {
  id: '019a0000-0000-7000-8000-000000000001',
  title: '海辺の旅',
  destinationRegionIds: ['okinawa', 'kyushu'],
  startDate: '2027-01-11',
  endDate: '2027-01-14',
  description: '  海\n山  ',
  highlights: ['海', '海', '山'],
}

test('初回取得値を独立した Edit Draft に写し、Highlight の各行に固有 key を割り当てる', () => {
  const draft = PlanEditDraft.initialize(undefined, plan)
  assert.deepEqual(draft.form, TravelPlanContentForm.fromPlan(plan))
  assert.notEqual(draft.form.destinationRegionIds, plan.destinationRegionIds)
  assert.notEqual(draft.form.highlights, plan.highlights)
  assert.deepEqual(draft.highlightKeys, [0, 1, 2])
  assert.equal(draft.nextHighlightKey, 3)
  assert.equal(TravelPlanContentForm.isValid(draft.form), true)
})

test('同一 scope の再取得で未保存入力を置換しない', () => {
  const initial = PlanEditDraft.initialize(undefined, plan)
  const edited = {
    ...initial,
    form: { ...initial.form, title: '編集したプラン名', endDate: '', description: '' },
  }
  const observed = { ...plan, title: '新しい取得値' }
  assert.equal(PlanEditDraft.initialize(edited, observed), edited)
  const input = TravelPlanContentForm.toInput(edited.form)
  assert.equal(input.title, '編集したプラン名')
  assert.equal(input.endDate, undefined)
  assert.equal(input.description, undefined)
  assert.equal(plan.description, '  海\n山  ')
})

test('別の編集 scope では新規初期化し、未設定項目も編集可能な入力表現を作る', () => {
  const first = PlanEditDraft.initialize(undefined, plan)
  const second = PlanEditDraft.initialize(undefined, {
    ...plan,
    id: '019a0000-0000-7000-8000-000000000002',
    title: '別の旅',
    endDate: undefined,
    description: undefined,
    highlights: [],
  })
  assert.notEqual(first, second)
  assert.equal(second.form.title, '別の旅')
  assert.equal(second.form.endDate, '')
  assert.equal(second.form.description, '')
  assert.deepEqual(second.highlightKeys, [])
  assert.equal(second.nextHighlightKey, 0)
})

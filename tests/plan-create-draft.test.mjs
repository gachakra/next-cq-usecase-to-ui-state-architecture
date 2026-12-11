import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules()
const { PlanCreateDraft } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanCreateDraft.ts')
const { TravelPlanContentForm } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm.ts')
resolver.deregister()

test('初回選択だけでタイトルを生成し、その後の変更・全削除で上書きしない', () => {
  const blank = PlanCreateDraft.new([])
  const selected = PlanCreateDraft.changeRegions(blank, ['chugoku', 'kansai'])
  assert.equal(blank.form.title, '')
  assert.deepEqual(blank.form.destinationRegionIds, [])
  assert.equal(selected.form.title, '中国・関西への旅')
  const changed = PlanCreateDraft.changeRegions(selected, ['hokkaido'])
  assert.equal(changed.form.title, selected.form.title)
  assert.equal(PlanCreateDraft.changeRegions(changed, []).form.title, selected.form.title)
})

test('URL 初期値・手動入力・手動消去の後にタイトルを再生成しない', () => {
  const prefilled = PlanCreateDraft.new(['shikoku', 'kansai'])
  assert.equal(prefilled.form.title, '四国・関西への旅')
  assert.equal(PlanCreateDraft.changeRegions(prefilled, ['kanto']).form.title, prefilled.form.title)
  for (const title of ['', '自分の旅']) {
    const edited = PlanCreateDraft.changeTitle(PlanCreateDraft.new([]), title)
    assert.equal(PlanCreateDraft.changeRegions(edited, ['kansai']).form.title, title)
  }
})

test('日付の変更確定時に有効な逆順だけを交換し、帰着日の消去を許す', () => {
  const initial = PlanCreateDraft.changeStartDate(PlanCreateDraft.new(['kansai']), '2027-04-13')
  const editing = PlanCreateDraft.changeEndDate(initial, '2027-04-10')
  assert.equal(editing.form.startDate, '2027-04-13')
  assert.equal(editing.form.endDate, '2027-04-10')
  const ordered = PlanCreateDraft.commitDates(editing)
  assert.equal(ordered.form.startDate, '2027-04-10')
  assert.equal(ordered.form.endDate, '2027-04-13')
  const cleared = PlanCreateDraft.changeEndDate(ordered, '')
  assert.equal(cleared.form.endDate, '')
  assert.equal(TravelPlanContentForm.toInput(cleared.form).endDate, undefined)
  assert.equal(initial.form.startDate, '2027-04-13')
  assert.equal(PlanCreateDraft.commitDates(cleared), cleared)
})

test('Highlight の key は削除・追加で再利用せず、保存値に含めない', () => {
  const initial = PlanCreateDraft.new(['kansai'])
  const first = PlanCreateDraft.addHighlight(initial)
  const second = PlanCreateDraft.addHighlight(first)
  const edited = PlanCreateDraft.changeHighlight(second, second.highlightKeys[1], ' 海辺 ')
  const removed = PlanCreateDraft.removeHighlight(edited, first.highlightKeys[0])
  const added = PlanCreateDraft.addHighlight(removed)
  assert.deepEqual(removed.highlightKeys, [second.highlightKeys[1]])
  assert.deepEqual(removed.form.highlights, [' 海辺 '])
  assert.deepEqual(TravelPlanContentForm.toInput(removed.form).highlights, [' 海辺 '])
  assert.notEqual(added.highlightKeys[1], first.highlightKeys[0])
  assert.deepEqual(added.form.highlights, [' 海辺 ', ''])
  assert.deepEqual(initial.form.highlights, [])
  assert.deepEqual(second.form.highlights, ['', ''])
})

test('空の Highlight が保存可否に反映される', () => {
  const valid = PlanCreateDraft.changeStartDate(PlanCreateDraft.new(['kansai']), '2027-04-10')
  const invalid = PlanCreateDraft.addHighlight(valid)
  assert.equal(TravelPlanContentForm.isValid(valid.form), true)
  assert.equal(TravelPlanContentForm.isValid(invalid.form), false)
  assert.equal(TravelPlanContentForm.isValid(PlanCreateDraft.changeHighlight(invalid, invalid.highlightKeys[0], ' ').form), true)
})

test('連続した日付編集では反対側の値を交換せず、確定時だけ整列する', () => {
  const initial = PlanCreateDraft.changeEndDate(
      PlanCreateDraft.changeStartDate(PlanCreateDraft.new(['kansai']), '2027-04-20'), '2027-05-10')
  const first = PlanCreateDraft.changeEndDate(initial, '2027-04-10')
  const second = PlanCreateDraft.changeEndDate(first, '2027-03-10')
  assert.equal(first.form.startDate, '2027-04-20')
  assert.equal(second.form.startDate, '2027-04-20')
  assert.equal(second.form.endDate, '2027-03-10')
  const committed = PlanCreateDraft.commitDates(second)
  assert.equal(committed.form.startDate, '2027-03-10')
  assert.equal(committed.form.endDate, '2027-04-20')
  assert.equal(PlanCreateDraft.commitDates(committed), committed)

  const start = PlanCreateDraft.changeStartDate(initial, '2027-06-20')
  assert.equal(start.form.endDate, '2027-05-10')
  assert.equal(PlanCreateDraft.commitDates(start).form.endDate, '2027-06-20')
})

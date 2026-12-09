import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

const sourceRoot = new URL('../src/', import.meta.url)
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href)) {
      const base = specifier.startsWith('@/')
          ? new URL(specifier.slice(2), sourceRoot)
          : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : undefined
      if (base && existsSync(new URL(base.href + '.ts'))) {
        return nextResolve(base.href + '.ts', context)
      }
    }
    return nextResolve(specifier, context)
  },
})
const { Region } = await import('../src/contexts/TravelPlanner/kernel/Place/domain/entities/Region.ts')
const { RegionId } = await import('../src/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId.ts')
const { RegionOption } = await import('../src/contexts/TravelPlanner/kernel/Place/presentation/view-models/RegionOption.ts')
const { readDestinationRegionQuery } = await import('../src/ui/support/navigation/readDestinationRegionQuery.ts')
resolver.deregister()

// Nu b6130c8 tests/ui/TravelPlanPages.test.ts の検索・URL 初期値の assertion を
// 純粋な Operation の境界で検証する。Picker / Form の操作 assertion は後続 UI の対象。
test('漢字・ひらがな・カタカナ・地域 ID を同じ候補に揃える', () => {
  for (const term of ['関西', 'かんさい', 'カンサイ', 'kansai']) {
    assert.deepEqual(RegionOption.matching(term), [{ value: RegionId.Kansai, label: '関西' }])
  }
  assert.deepEqual(RegionOption.matching('地域不明'), [])
})

test('半角かな・全角英字・大小文字・前後空白を正規化する', () => {
  for (const term of [' ｶﾝｻｲ ', ' ＫＡＮＳＡＩ ', ' KanSAI ', ' かんさい ']) {
    assert.deepEqual(RegionOption.matching(term), [{ value: RegionId.Kansai, label: '関西' }])
  }
})

test('空検索は固定9地域を Domain 順で返し、部分一致も Domain 順を保つ', () => {
  const options = Region.all.map(region => ({ value: region.id, label: region.name }))
  assert.deepEqual(RegionOption.matching(''), options)
  assert.equal(options.length, 9)
  assert.deepEqual(RegionOption.matching(' \t '), options)
  assert.deepEqual(RegionOption.matching('かん'), [
    { value: RegionId.Kanto, label: '関東' },
    { value: RegionId.Kansai, label: '関西' },
  ])
  assert.deepEqual(RegionOption.matching('ch'), [
    { value: RegionId.Chubu, label: '中部' },
    { value: RegionId.Chugoku, label: '中国' },
  ])
})

test('URL の不明値・null・重複を除き、既知地域の初出順を保つ', () => {
  const query = ['chugoku', null, 'unknown', 'chugoku', 'kansai']
  assert.deepEqual(readDestinationRegionQuery(query), [RegionId.Chugoku, RegionId.Kansai])
  assert.deepEqual(query, ['chugoku', null, 'unknown', 'chugoku', 'kansai'])
  assert.deepEqual(readDestinationRegionQuery('kansai'), [RegionId.Kansai])
})

test('URL の入力を暗黙補正せず、既知のコードだけを受け入れる', () => {
  for (const query of [undefined, null, '', '関西', 'KANSAI', ' kansai ', 1, {}, ['unknown'], [['kansai']]]) {
    assert.deepEqual(readDestinationRegionQuery(query), [])
  }
  // Next の反復 query 表現は呼出側で配列へ適応する。
  const params = new URLSearchParams('region=okinawa&region=kanto&region=okinawa&region=unknown')
  assert.deepEqual(readDestinationRegionQuery(params.getAll('region')), [RegionId.Okinawa, RegionId.Kanto])
  assert.deepEqual(readDestinationRegionQuery(new URLSearchParams().getAll('region')), [])
})

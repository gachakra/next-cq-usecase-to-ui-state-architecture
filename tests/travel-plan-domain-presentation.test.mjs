import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { describe, it } from 'node:test'
import { v4, v7 } from 'uuid'

const sourceRoot = new URL('../src/', import.meta.url)

// Node の native TypeScript 実行で、Next の alias と拡張子なし import を解決する。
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

const { RegionId } = await import('../src/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId.ts')
const { Region } = await import('../src/contexts/TravelPlanner/kernel/Place/domain/entities/Region.ts')
const { TravelPlan } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan.ts')
const { TravelPlanId } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId.ts')
const { TravelPlanTitle } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle.ts')
const { TravelPlanInvariantError, TravelPlanInvariantErrorCode } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError.ts')
const { DomainInvariantError } = await import('../src/contexts/TravelPlanner/shared/errors/DomainInvariantError.ts')
const { AppError } = await import('../src/framework/error/AppError.ts')
const { TravelPlanContentForm } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm.ts')
const { TravelPlanTemporalStatus } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/statuses/TravelPlanTemporalStatus.ts')
const { Uuids } = await import('../src/support/Uuid/Uuids.ts')
const { Strings } = await import('../src/support/String/Strings.ts')
const { DateTimes } = await import('../src/support/DateTime/DateTimes.ts')
const { YmdFormat } = await import('../src/support/DateTime/YmdFormat.ts')
resolver.deregister()

// Nu b6130c8 の TravelPlanDomain / Presentation / Status、Place、
// DateTimes、UuidAndStringValidation の関連 assertion を Node Test へ適応する。
const travelPlan = TravelPlan.create({
  id: TravelPlanId.parse('01a162e1-5b04-708d-b034-8f69ae651789'),
  title: TravelPlanTitle.parse('秋の旅'),
  destinationRegionIds: [RegionId.Shikoku],
  startDate: '2026-10-11',
  endDate: '2026-10-14',
  highlights: ['美術館'],
})

describe('Domain identity and values', () => {
  it('固定9地域の順序・名称と Identity を保つ', () => {
    assert.deepEqual(Region.all.map(region => region.name), ['北海道', '東北', '関東', '中部', '関西', '中国', '四国', '九州', '沖縄'])
    assert.deepEqual(Region.all.map(region => region.id), RegionId.all)
    assert.equal(RegionId.all.length, 9)
    assert.equal(RegionId.isValid('関西'), false)
    assert.equal(RegionId.isValid('unknown'), false)
  })

  it('小文字 canonical UUID v7 だけを受理し、暗黙補正しない', () => {
    const id = v7()
    assert.equal(Uuids.isCanonicalV7(id), true)
    assert.equal(TravelPlanId.parse(id), id)
    for (const invalid of [id.toUpperCase(), v4(), id.slice(1), 100, null, undefined, ' ' + id, id + ' ']) {
      assert.equal(Uuids.isCanonicalV7(invalid), false)
      assert.equal(TravelPlanId.isValid(invalid), false)
      assert.throws(() => TravelPlanId.parse(invalid), RangeError)
    }
  })

  it('title は trim 後1〜80文字のみを受理する', () => {
    assert.equal(TravelPlanTitle.parse('  旅  '), '旅')
    assert.equal(TravelPlanTitle.parse('  ' + '旅'.repeat(80) + '  '), '旅'.repeat(80))
    for (const title of ['', ' \t\n ', '旅'.repeat(81)]) {
      assert.throws(() => TravelPlanTitle.parse(title), error => {
        assert.ok(error instanceof TravelPlanInvariantError)
        assert.equal(error.code, TravelPlanInvariantErrorCode.InvalidTitleLength)
        assert.equal(error.message, 'Travel plan title must contain between 1 and 80 characters.')
        return true
      })
    }
  })

  it('行き先の選択順と defensive copy を保つ', () => {
    const selected = [RegionId.Chugoku, RegionId.Shikoku]
    const created = TravelPlan.create({ ...travelPlan, destinationRegionIds: selected })
    selected.reverse()
    assert.deepEqual(created.destinationRegionIds, [RegionId.Chugoku, RegionId.Shikoku])
    assert.notEqual(created.destinationRegionIds, selected)
  })

  for (const regionIds of [[], ['kansai', 'kansai'], ['unknown'], ['01a16700-0000-7000-8000-000000000001']]) {
    it('不正な行き先を拒否する: ' + JSON.stringify(regionIds), () => {
      assert.throws(() => TravelPlan.create({ ...travelPlan, destinationRegionIds: regionIds }), error => {
        assert.ok(error instanceof TravelPlanInvariantError)
        assert.ok(error instanceof DomainInvariantError)
        assert.ok(error instanceof AppError)
        assert.equal(error.code, TravelPlanInvariantErrorCode.InvalidDestinationRegions)
        assert.equal(error.message, 'A plan must have one or more distinct, known destination regions.')
        assert.equal('userMessage' in error, false)
        return true
      })
    })
  }

  for (const description of [{}, { description: undefined }, { description: '補足' }]) {
    it('description presence と配列の独立性を保つ: ' + String(Object.hasOwn(description, 'description')) + '/' + String(description.description), () => {
      const source = Object.freeze({ ...travelPlan, ...description, highlights: Object.freeze(['美術館']) })
      const created = TravelPlan.create(source)
      assert.deepEqual(created, source)
      assert.notEqual(created, source)
      assert.notEqual(created.highlights, source.highlights)
      assert.equal(Object.hasOwn(created, 'description'), Object.hasOwn(source, 'description'))
    })
  }
})

describe('TravelPlanContentForm', () => {
  it('Form / Input / Domain の配列を共有しない', () => {
    const createForm = TravelPlanContentForm.new()
    const editForm = TravelPlanContentForm.fromPlan(travelPlan)
    const input = TravelPlanContentForm.toInput(editForm)
    editForm.destinationRegionIds.push(RegionId.Chugoku)
    assert.deepEqual(input.destinationRegionIds, [RegionId.Shikoku])
    assert.deepEqual(travelPlan.destinationRegionIds, [RegionId.Shikoku])
    editForm.highlights.push('未保存のハイライト')
    assert.deepEqual(createForm.highlights, [])
    assert.deepEqual(input.highlights, ['美術館'])
    assert.deepEqual(travelPlan.highlights, ['美術館'])
    assert.equal(Object.hasOwn(TravelPlanContentForm.toInput(createForm), 'description'), true)
  })

  it('選択順で Create 名を生成し、入力配列を共有しない', () => {
    const selected = [RegionId.Kansai, RegionId.Chugoku, RegionId.Shikoku]
    const form = TravelPlanContentForm.new(selected)
    const input = TravelPlanContentForm.toInput(form)
    assert.equal(form.title, '関西・中国・四国への旅')
    form.destinationRegionIds.shift()
    assert.equal(selected.length, 3)
    assert.deepEqual(input.destinationRegionIds, selected)
    assert.ok(TravelPlanContentForm.initialTitle(RegionId.all).length <= 80)
    assert.deepEqual(TravelPlanContentForm.fromPlan(undefined), TravelPlanContentForm.new())
  })

  for (const [title, valid] of [['', false], [' \t\n ', false], ['  旅  ', true], ['旅'.repeat(80), true], ['  ' + '旅'.repeat(80) + '  ', true], ['旅'.repeat(81), false]]) {
    it('title の trim 後の長さを判定し入力を保持する: ' + JSON.stringify(title), () => {
      const form = Object.freeze({ ...TravelPlanContentForm.fromPlan(travelPlan), title })
      assert.equal(TravelPlanContentForm.isValid(form), valid)
      assert.equal(form.title, title)
    })
  }

  for (const [ids, valid] of [[[], false], [[RegionId.Kansai], true], [[RegionId.Chugoku, RegionId.Kansai], true], [[RegionId.Kansai, RegionId.Kansai], false], [['01a16700-0000-7000-8000-000000000001'], false]]) {
    it('既知の重複しない地域のみ許可する: ' + JSON.stringify(ids), () => {
      const form = { ...TravelPlanContentForm.fromPlan(travelPlan), destinationRegionIds: ids }
      assert.equal(TravelPlanContentForm.isValid(form), valid)
      const input = TravelPlanContentForm.toInput(form)
      assert.deepEqual(input.destinationRegionIds, ids)
      assert.notEqual(input.destinationRegionIds, ids)
    })
  }

  for (const date of ['2026-2-03', '2026-02-30']) {
    it('不正な開始日・帰着日を拒否する: ' + date, () => {
      const form = TravelPlanContentForm.fromPlan(travelPlan)
      assert.equal(TravelPlanContentForm.isValid({ ...form, startDate: date }), false)
      assert.equal(TravelPlanContentForm.isValid({ ...form, endDate: date }), false)
    })
  }

  it('帰着日未定を own undefined へ写し、出発日は必須とする', () => {
    const form = TravelPlanContentForm.fromPlan({ ...travelPlan, endDate: undefined })
    assert.equal(form.endDate, '')
    assert.equal(TravelPlanContentForm.isValid(form), true)
    assert.equal(TravelPlanContentForm.isValid({ ...form, startDate: '' }), false)
    const input = TravelPlanContentForm.toInput(form)
    assert.equal(Object.hasOwn(input, 'endDate'), true)
    assert.equal(input.endDate, undefined)
    assert.equal(Object.hasOwn(input, 'placeIdsToVisit'), false)
    assert.equal(Object.hasOwn(form, 'visits'), false)
  })

  it('同日を許可し、逆順を validity / toInput で暗黙交換しない', () => {
    const form = Object.freeze({ ...TravelPlanContentForm.fromPlan(travelPlan), startDate: '2026-10-14', endDate: '2026-10-11' })
    assert.equal(TravelPlanContentForm.isValid({ ...form, endDate: form.startDate }), true)
    assert.equal(TravelPlanContentForm.isValid(form), false)
    const input = TravelPlanContentForm.toInput(form)
    assert.equal(input.startDate, '2026-10-14')
    assert.equal(input.endDate, '2026-10-11')
    assert.equal(form.startDate, input.startDate)
    assert.equal(form.endDate, input.endDate)
  })

  for (const [highlights, valid] of [[[], true], [['美術館'], true], [[' '], true], [['美術館', ''], false]]) {
    it('空配列を許し空 highlight だけを拒否する: ' + JSON.stringify(highlights), () => {
      Object.freeze(highlights)
      const form = { ...TravelPlanContentForm.fromPlan(travelPlan), highlights }
      assert.equal(TravelPlanContentForm.isValid(form), valid)
      assert.equal(form.highlights, highlights)
    })
  }

  for (const description of ['', ' \t\n ', '補足説明']) {
    it('description の空文字だけを own undefined に変換する: ' + JSON.stringify(description), () => {
      const form = { ...TravelPlanContentForm.fromPlan(travelPlan), description }
      assert.equal(TravelPlanContentForm.isValid(form), true)
      const input = TravelPlanContentForm.toInput(form)
      assert.equal(Object.hasOwn(input, 'description'), true)
      assert.equal(input.description, description === '' ? undefined : description)
      assert.equal(form.description, description)
    })
  }

  it('他項目が invalid でも有効な逆順日付を非破壊で交換する', () => {
    const form = Object.freeze({ ...TravelPlanContentForm.fromPlan(travelPlan), startDate: '2026-10-14', endDate: '2026-10-11', title: '', destinationRegionIds: [], description: '  補足  ', highlights: Object.freeze(['']) })
    const original = structuredClone(form)
    const ordered = TravelPlanContentForm.orderDates(form)
    assert.notEqual(ordered, form)
    assert.deepEqual(ordered, { ...original, startDate: '2026-10-11', endDate: '2026-10-14' })
    assert.equal(ordered.highlights, form.highlights)
    assert.deepEqual(form, original)
    assert.equal(TravelPlanContentForm.isValid(ordered), false)
  })

  for (const [startDate, endDate] of [['', '2026-10-11'], ['2026-10-14', ''], ['2026-02-30', '2026-02-01'], ['2026-03-01', '2026-02-30'], ['2026-10-11', '2026-10-11'], ['2026-10-11', '2026-10-14']]) {
    it('空欄・不正・同日・昇順で元の参照を返す: ' + startDate + '/' + endDate, () => {
      const form = Object.freeze({ ...TravelPlanContentForm.fromPlan(travelPlan), startDate, endDate })
      assert.equal(TravelPlanContentForm.orderDates(form), form)
    })
  }

  it('取得時の逆順日付を fromPlan で保持する', () => {
    const plan = TravelPlan.create({ ...travelPlan, startDate: '2026-10-14', endDate: '2026-10-11' })
    const form = TravelPlanContentForm.fromPlan(plan)
    assert.equal(form.startDate, plan.startDate)
    assert.equal(form.endDate, plan.endDate)
    assert.equal(TravelPlanContentForm.isValid(form), false)
  })
})

describe('TravelPlanTemporalStatus', () => {
  for (const [startDate, endDate, today, expected] of [
    ['2026-11-02', '2026-11-05', '2026-11-01', 'upcoming'],
    ['2026-11-02', '2026-11-05', '2026-11-02', 'ongoing'],
    ['2026-11-02', '2026-11-05', '2026-11-03', 'ongoing'],
    ['2026-11-02', '2026-11-05', '2026-11-05', 'ongoing'],
    ['2026-11-02', '2026-11-05', '2026-11-06', 'past'],
    ['2026-11-02', '2026-11-02', '2026-11-02', 'ongoing'],
    ['2026-11-02', undefined, '2026-11-01', 'upcoming'],
    ['2026-11-02', undefined, '2026-11-02', 'ongoing'],
    ['2026-11-02', undefined, '2027-12-15', 'ongoing'],
  ]) {
    it('予定期間を分類する: ' + [startDate, endDate, today, expected].join('/'), () => {
      assert.equal(TravelPlanTemporalStatus.from({ startDate, endDate }, today), expected)
    })
  }
})

describe('Framework-independent Support', () => {
  it('trim 後の長さを inclusive range で検査する', () => {
    const value = '  title  '
    assert.equal(Strings.hasTrimmedLengthBetween(value, 5, 5), true)
    assert.equal(value, '  title  ')
    assert.equal(Strings.hasTrimmedLengthBetween(value, 6, 10), false)
    assert.equal(Strings.hasTrimmedLengthBetween('    ', 1, 120), false)
    assert.equal(Strings.hasTrimmedLengthBetween('  ok  ', 1, 2), true)
    assert.equal(Strings.hasTrimmedLengthBetween('', 0, 0), true)
    assert.equal(Strings.hasTrimmedLengthBetween(123, 1, 120), false)
  })

  for (const date of ['', '2026-2-03', '2026-02-3', '2026/02/03', '2026-02-03T00:00:00Z', '2026-02-03\n', ' 2026-02-03', '0000-01-01', '10000-01-01', '2026-00-01', '2026-13-01', '2026-01-00', '2026-01-32', '2026-04-31', '2026-02-30', '2026-02-29', '1900-02-29', '2100-02-29']) {
    it('不正暦日を拒否する: ' + JSON.stringify(date), () => assert.equal(DateTimes.isValidYmd(date), false))
  }
  for (const date of ['0001-01-01', '0096-02-29', '1900-02-28', '2000-02-29', '2024-02-29', '2026-04-30', '9999-12-31']) {
    it('実在暦日を受理する: ' + date, () => assert.equal(DateTimes.isValidYmd(date), true))
  }

  it('明示形式と strict な固定幅検証を維持する', () => {
    for (const [value, format, valid] of [
      ['2026-10-09', YmdFormat.Hyphen, true], ['2026/10/09', YmdFormat.Slash, true], ['20261009', YmdFormat.Compact, true],
      ['2026/10/09', YmdFormat.Hyphen, false], ['2026-10-09', YmdFormat.Slash, false], ['2026-10-09', YmdFormat.Compact, false],
      ['2024/02/29', YmdFormat.Slash, true], ['2026/02/29', YmdFormat.Slash, false], ['20000229', YmdFormat.Compact, true], ['19000229', YmdFormat.Compact, false],
      ['2026/2/03', YmdFormat.Slash, false], ['2026109', YmdFormat.Compact, false], ['2026/10/09\n', YmdFormat.Slash, false], ['20261009\n', YmdFormat.Compact, false],
    ]) {
      assert.equal(DateTimes.isValidYmd(value, format), valid)
    }
    assert.equal(DateTimes.isValidYmd('2026/10/09', 'YYYY/MM/DD'), true)
    assert.equal(DateTimes.isValidYmd('20261009', 'YYYYMMDD'), true)
    assert.equal(DateTimes.isValidYmd('2026/10/09'), false)
    assert.equal(DateTimes.isValidYmd('20261009'), false)
    assert.equal(DateTimes.isValidYmd('09/10/2026', 'DD/MM/YYYY'), false)
    assert.equal(DateTimes.isValidYmd('2026-10-09', 'toString'), false)
  })

  it('UTC 暦日へ年の補正なしで変換し、不正入力を拒否する', () => {
    for (const date of ['0001-01-01', '0096-02-29', '2026-10-11', '9999-12-31']) {
      assert.equal(DateTimes.parseYmdAsUtcDate(date).toISOString(), date + 'T00:00:00.000Z')
    }
    for (const [value, format] of [['2026-10-11', YmdFormat.Hyphen], ['2026/10/11', YmdFormat.Slash], ['20261011', YmdFormat.Compact]]) {
      assert.equal(DateTimes.parseYmdAsUtcDate(value, format).toISOString(), '2026-10-11T00:00:00.000Z')
    }
    for (const value of ['2026-02-30', '0000-01-01', '2026/10/11', '2026-10-11T00:00:00Z', '2026-10-11\n']) {
      assert.throws(() => DateTimes.parseYmdAsUtcDate(value), RangeError)
    }
  })

  it('UTC 暦日の差分を開始日加算なしで計算する', () => {
    for (const [start, end, expected] of [['2026-10-11', '2026-10-11', 0], ['2026-10-11', '2026-10-14', 3], ['2026-10-14', '2026-10-11', -3], ['2024-02-28', '2024-03-01', 2], ['2026-12-31', '2027-01-01', 1], ['0099-12-31', '0100-01-01', 1], ['2026-03-08', '2026-03-09', 1], ['2011-12-29', '2011-12-31', 2]]) {
      assert.equal(DateTimes.differenceInUtcCalendarDays(DateTimes.parseYmdAsUtcDate(start), DateTimes.parseYmdAsUtcDate(end)), expected)
    }
    const start = new Date('2026-10-11T23:59:00Z')
    const end = new Date('2026-10-12T00:01:00Z')
    const originalStart = start.getTime()
    const originalEnd = end.getTime()
    assert.equal(DateTimes.differenceInUtcCalendarDays(start, end), 1)
    assert.equal(start.getTime(), originalStart)
    assert.equal(end.getTime(), originalEnd)
    assert.equal(DateTimes.differenceInUtcCalendarDays(new Date('2026-10-12T23:59:00Z'), end), 0)
    const dstStart = new Date('2026-03-07T23:00:00-08:00')
    const dstEnd = new Date('2026-03-08T23:00:00-07:00')
    assert.equal((dstEnd.getTime() - dstStart.getTime()) / 3_600_000, 23)
    assert.equal(DateTimes.differenceInUtcCalendarDays(dstStart, dstEnd), 1)
    assert.throws(() => DateTimes.differenceInUtcCalendarDays(new Date(NaN), end), RangeError)
    assert.throws(() => DateTimes.differenceInUtcCalendarDays(start, new Date(NaN)), RangeError)
  })

  it('locale 表示順でなく指定 timezone に従い、invalid formatter を拒否する', () => {
    const options = { timeZone: 'Asia/Tokyo', calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit' }
    const instant = new Date('2026-11-04T15:00:00Z')
    for (const locale of ['ja-JP', 'en-US']) {
      assert.equal(DateTimes.formatYmd(instant, new Intl.DateTimeFormat(locale, options)), '2026-11-05')
    }
    assert.equal(DateTimes.formatYmd(instant, new Intl.DateTimeFormat('ja-JP', { ...options, timeZone: 'UTC' })), '2026-11-04')
    assert.throws(() => DateTimes.formatYmd(instant, new Intl.DateTimeFormat('ja-JP', { year: 'numeric' })), RangeError)
    assert.throws(() => DateTimes.formatYmd(instant, new Intl.DateTimeFormat('ja-JP', { ...options, calendar: 'japanese' })), RangeError)
    assert.throws(() => DateTimes.formatYmd(new Date(NaN), new Intl.DateTimeFormat('ja-JP', options)), RangeError)
  })
})

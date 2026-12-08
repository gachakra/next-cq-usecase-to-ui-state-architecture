import assert from 'node:assert/strict'
import { describe, it, mock } from 'node:test'

import { Objects } from '../src/support/Object/Objects.ts'

// Nu b6130c8 tests/support/Objects.test.ts の全12ケースを node:test へ適応。
// deepStrictEqual は prototype も比較するため、期待値も null prototype とする。
const ownObject = fields => Object.assign(Object.create(null), fields)

describe('Objects.mapOwnProperties', () => {
  it('空の source / mapper では新しい空 object を返す', () => {
    const source = {}
    const result = Objects.mapOwnProperties(source, {})
    assert.deepEqual(result, ownObject({}))
    assert.notEqual(result, source)
    assert.equal(Object.getPrototypeOf(result), null)
    assert.deepEqual(Objects.mapOwnProperties({ value: 1 }, {}), ownObject({}))
  })

  it('省略と継承を除外し、own undefined と falsy value を保持する', () => {
    class Changes {
      get inherited() {
        throw new Error('inherited getter must not run')
      }

      present = undefined
      zero = 0
      off = false
      empty = ''
      unused = 7
    }

    const source = new Changes()
    Reflect.deleteProperty(source, 'absent')
    const absent = mock.fn(value => value)
    const inherited = mock.fn(value => value)
    const present = mock.fn(value => value)
    const result = Objects.mapOwnProperties(source, {
      absent,
      inherited,
      present,
      zero: value => value,
      off: value => value,
      empty: value => value,
    })

    assert.equal(absent.mock.callCount(), 0)
    assert.equal(inherited.mock.callCount(), 0)
    assert.equal(present.mock.callCount(), 1)
    assert.deepEqual(present.mock.calls[0].arguments, [undefined])
    assert.deepEqual(result, ownObject({
      present: undefined,
      zero: 0,
      off: false,
      empty: '',
    }))
    assert.equal(Object.hasOwn(result, 'present'), true)
    assert.equal(Object.hasOwn(result, 'absent'), false)
    assert.equal(Object.hasOwn(result, 'inherited'), false)
    assert.equal(Object.hasOwn(result, 'unused'), false)
    assert.equal(source.unused, 7)
    assert.equal(source.present, undefined)
    assert.notEqual(result, source)
  })

  it('省略した Object.prototype と同名の key は undefined として読み出せる', () => {
    const source = { toString: 'text' }
    Reflect.deleteProperty(source, 'toString')
    const mapper = mock.fn(value => value?.length ?? 0)
    const result = Objects.mapOwnProperties(source, { toString: mapper })

    assert.equal(mapper.mock.callCount(), 0)
    assert.equal(Object.hasOwn(result, 'toString'), false)
    assert.equal(result.toString?.toFixed(0), undefined)
    assert.equal(Reflect.get(result, 'constructor'), undefined)
    assert.equal(Reflect.get(result, '__proto__'), undefined)

    source.toString = 'text'
    const mapped = Objects.mapOwnProperties(source, { toString: mapper })
    assert.equal(mapper.mock.callCount(), 1)
    assert.deepEqual(mapper.mock.calls[0].arguments, ['text'])
    assert.equal(Object.hasOwn(mapped, 'toString'), true)
    assert.equal(mapped.toString?.toFixed(0), '4')
  })

  it('未マップの Object 標準 member は存在せず、明示的な同名 key は変換できる', () => {
    const result = Objects.mapOwnProperties({ amount: 2 }, { amount: value => value * 2 })
    assert.equal(result.amount, 4)

    for (const key of Object.getOwnPropertyNames(Object.prototype)) {
      assert.equal(Object.hasOwn(result, key), false)
      assert.equal(Reflect.get(result, key), undefined)
    }

    const mappedMember = Objects.mapOwnProperties({ hasOwnProperty: 2 }, {
      hasOwnProperty: value => value * 2,
    })
    assert.equal(mappedMember.hasOwnProperty, 4)
    const mappedCallable = Objects.mapOwnProperties({ toString: 2 }, {
      toString: value => () => String(value * 2),
    })
    assert.equal(mappedCallable.toString?.(), '4')
  })

  it('union output の各分岐で同名 key の変換と absence を維持する', () => {
    const source = { kind: 'text', toString: 2, amount: 5 }
    const text = Objects.mapOwnProperties(source, {
      kind: () => 'text',
      toString: value => String(value),
    })
    const amount = Objects.mapOwnProperties(source, {
      kind: () => 'amount',
      amount: value => value * 2,
    })
    assert.equal(text.kind, 'text')
    assert.equal(text.toString, '2')
    assert.equal(Object.hasOwn(text, 'toString'), true)
    assert.equal(amount.kind, 'amount')
    assert.equal(amount.toString, undefined)
    assert.equal(Object.hasOwn(amount, 'toString'), false)
    assert.equal(Object.getPrototypeOf(text), null)
    assert.equal(Object.getPrototypeOf(amount), null)
  })

  it('this に依存しない mapper を unbound で実行する', () => {
    function mapper(value) {
      assert.equal(this, undefined)
      return value * 2
    }
    assert.deepEqual(Objects.mapOwnProperties({ value: 3 }, { value: mapper }), ownObject({ value: 6 }))
  })

  it('own value を別の型へ変換しても source / mappers を変更しない', () => {
    const source = Object.freeze({ value: 42 })
    const mapper = mock.fn(value => value.toString())
    const mappers = Object.freeze({ value: mapper })
    assert.deepEqual(Objects.mapOwnProperties(source, mappers), ownObject({ value: '42' }))
    assert.equal(source.value, 42)
    assert.equal(mappers.value, mapper)
  })

  it('mapper が undefined を返しても own property を生成する', () => {
    const result = Objects.mapOwnProperties({ visitId: 'visit' }, {
      visitId: () => undefined,
    })
    assert.equal(Object.hasOwn(result, 'visitId'), true)
    assert.equal(result.visitId, undefined)
  })

  it('継承した mapper と未指定の optional mapper は実行しない', () => {
    class Mappers {
      value(value) {
        throw new Error(`inherited mapper called: ${value}`)
      }
    }
    const optional = {}
    assert.deepEqual(Objects.mapOwnProperties({ value: 1 }, new Mappers()), ownObject({}))
    assert.deepEqual(Objects.mapOwnProperties({ value: 1 }, optional), ownObject({}))
    const omitted = { value: undefined }
    assert.deepEqual(Objects.mapOwnProperties({ value: 1 }, omitted), ownObject({}))
  })

  it('symbol / number / non-enumerable / getter / __proto__ を安全に処理する', () => {
    const symbol = Symbol('field')
    const getter = mock.fn(() => 4)
    const source = {
      1: 'text',
      [symbol]: 2,
      ['__proto__']: 3,
      get hidden() { return getter() },
    }
    Object.defineProperty(source, 'hidden', { enumerable: false })
    const mappers = {
      1: value => value.length,
      [symbol]: value => value + 1,
      ['__proto__']: value => value * 2,
      hidden: value => value * 2,
    }
    Object.defineProperty(mappers, 'hidden', { enumerable: false })

    const result = Objects.mapOwnProperties(source, mappers)
    assert.equal(result[1], 4)
    assert.equal(result[symbol], 3)
    assert.equal(result.hidden, 8)
    assert.equal(result['__proto__'], 6)
    assert.equal(Object.hasOwn(result, '__proto__'), true)
    assert.equal(Object.getPrototypeOf(result), null)
    assert.deepEqual(Object.getOwnPropertyDescriptor(result, 'hidden'), {
      value: 8,
      writable: true,
      enumerable: true,
      configurable: true,
    })
    assert.equal(getter.mock.callCount(), 1)
  })

  it('null prototype の source / mapper も処理する', () => {
    const source = { value: 1 }
    const mappers = { value: value => value + 1 }
    Object.setPrototypeOf(source, null)
    Object.setPrototypeOf(mappers, null)
    assert.deepEqual(Objects.mapOwnProperties(source, mappers), ownObject({ value: 2 }))
  })

  it('mapper の failure identity を保持する', () => {
    const failure = new Error('mapper failure')
    assert.throws(() => Objects.mapOwnProperties({ value: 1 }, {
      value: () => { throw failure },
    }), error => error === failure)
  })

  it('source に存在しない mapper は読まず、処理対象の非関数 mapper は拒否する', () => {
    const mappers = {
      get missing() { throw new Error('absent mapper must not be read') },
      value: null,
    }
    assert.deepEqual(Objects.mapOwnProperties({}, mappers), ownObject({}))
    assert.throws(() => Objects.mapOwnProperties({ value: 1 }, mappers), TypeError)
  })

  it('Reflect.ownKeys の順序で処理し、対象 mapper getter は一度だけ読む', () => {
    const symbol = Symbol('last')
    const calls = []
    const getter = mock.fn(() => value => { calls.push('first'); return value })
    const source = { first: 1, 2: 2, [symbol]: 3 }
    const mappers = {
      get first() { return getter() },
      [symbol]: value => { calls.push(symbol); return value },
      2: value => { calls.push('2'); return value },
    }
    assert.deepEqual(Objects.mapOwnProperties(source, mappers), ownObject(source))
    assert.deepEqual(calls, ['2', 'first', symbol])
    assert.equal(getter.mock.callCount(), 1)
  })
})

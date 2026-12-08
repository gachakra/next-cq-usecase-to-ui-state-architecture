import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { describe, it } from 'node:test'

const sourceRoot = new URL('../src/', import.meta.url)
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href) && specifier.startsWith('@/')) {
      return nextResolve(new URL(specifier.slice(2) + '.ts', sourceRoot).href, context)
    }
    return nextResolve(specifier, context)
  },
})
const { Errors } = await import('../src/support/Error/Errors.ts')
const { Objects } = await import('../src/support/Object/Objects.ts')
const { Strings } = await import('../src/support/String/Strings.ts')
const { TraceId } = await import('../src/support/Tracing/TraceId.ts')
resolver.deregister()

// Nu b6130c8 tests/support/ErrorUtilities.test.ts の純粋 utility assertion。
// ofetch/H3 固有の transport / Logger のテストは対象外。
describe('support utilities', () => {
  it('TraceId を boundary で正規化する', () => {
    assert.equal(TraceId.parse(' trace-123 '), 'trace-123')
    assert.equal(TraceId.tryParse('   '), undefined)
    assert.equal(TraceId.tryParse(undefined), undefined)
    assert.equal(TraceId.tryParse(' trace-123 '), 'trace-123')
    assert.throws(() => TraceId.parse('   '), RangeError)
  })

  it('unknown value を trim 済みの非空文字列または undefined に正規化する', () => {
    assert.equal(Strings.trimNonEmptyOrUndefined('  value  '), 'value')
    assert.equal(Strings.trimNonEmptyOrUndefined('   '), undefined)
    assert.equal(Strings.trimNonEmptyOrUndefined(123), undefined)
  })

  it('native Error と transport error shape から message を抽出する', () => {
    assert.equal(Errors.extractMessage(new Error('native failure')), 'native failure')
    assert.equal(Errors.extractMessage({
      data: { message: 'transport failure' },
    }), 'transport failure')
  })

  it('cause を辿り、循環する object graph でも停止する', () => {
    const root = new Error('root failure')
    const nested = { cause: root }
    const cyclic = { cause: nested }
    cyclic.data = cyclic
    Object.defineProperty(root, 'cause', { value: cyclic })

    assert.equal(Errors.extractMessage(cyclic), 'root failure')
    assert.equal(Errors.extractTraceId(cyclic), undefined)
  })

  it('cause chain に含まれる native Error を一度ずつ返す', () => {
    const root = new Error('root')
    const middle = new Error('middle', { cause: root })
    const outer = new Error('outer', { cause: middle })
    assert.deepEqual(Errors.causeChain(outer), [outer, middle, root])
  })

  it('null と Array を除く object を Record として判定する', () => {
    assert.equal(Objects.isRecord({ value: true }), true)
    assert.equal(Objects.isRecord([]), false)
    assert.equal(Objects.isRecord(null), false)
    assert.equal(Objects.isRecord(Object.create(null)), true)
    assert.equal(Objects.isRecord(new Error('error-like object')), true)
    assert.equal(Objects.isRecord(new Date()), true)
    assert.equal(Objects.isRecord(undefined), false)
    assert.equal(Objects.isRecord('text'), false)
  })
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerApplicationModules } from './support/registerApplicationModules.mjs'

const resolver = registerApplicationModules()
const { HttpResponseMapping } = await import('../src/support/Http/HttpResponseMapping.ts')
const { ApiResponseMappingError } = await import('../src/support/Http/errors/ApiResponseMappingError.ts')
const { Errors } = await import('../src/support/Error/Errors.ts')
resolver.deregister()

test('同期 Mapper を一度だけ実行し、元の data と mapped value の identity を保つ', () => {
  const data = Object.freeze({ id: 'a' })
  const mapped = Object.freeze({ title: '旅' })
  let calls = 0
  const result = HttpResponseMapping.apply({ data, meta: { traceId: 'trace-a' } }, value => {
    calls++
    assert.equal(value, data)
    return mapped
  })
  assert.equal(result, mapped)
  assert.equal(calls, 1)
  assert.equal(Object.hasOwn(result, 'meta'), false)
})

test('Mapping Error は original thrown value を変更せず同一応答の trace を保持する', () => {
  for (const original of [Object.freeze(new RangeError('private')), Object.freeze({ detail: 1 }), null, undefined, 'failure']) {
    for (const traceId of ['trace-a', undefined]) {
      assert.throws(() => HttpResponseMapping.apply({ data: 'dto', meta: { traceId } }, () => { throw original }), error => {
        assert.ok(error instanceof ApiResponseMappingError)
        assert.equal(error.cause, original)
        assert.equal(error.traceId, traceId)
        assert.equal(Errors.extractTraceId(error), traceId)
        return true
      })
    }
  }
})

test('Header 欠落時は meta の trace を捏造せず、既存 cause fallback と区別する', () => {
  const original = Object.freeze(Object.assign(new Error('private'), { traceId: 'other-origin' }))
  for (const traceId of [undefined, 'response-origin']) {
    assert.throws(() => HttpResponseMapping.apply({ data: 'dto', meta: { traceId } }, () => { throw original }), error => {
      assert.equal(error.cause, original)
      assert.equal(error.traceId, traceId)
      assert.equal(Errors.extractTraceId(error), traceId ?? 'other-origin')
      return true
    })
  }
})

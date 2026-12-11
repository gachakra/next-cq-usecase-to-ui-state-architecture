import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isKeyboardClick } from '../src/ui/support/interaction/isKeyboardClick.ts'

test('Keyboard 相当の click は detail 0 かつ Pointer origin がない場合に限る', () => {
  assert.equal(isKeyboardClick({ detail: 0 }), true)
  assert.equal(isKeyboardClick({ detail: 0, pointerType: '' }), true)
  assert.equal(isKeyboardClick({ detail: 1 }), false)
  for (const pointerType of ['mouse', 'touch', 'pen']) {
    assert.equal(isKeyboardClick({ detail: 0, pointerType }), false)
    assert.equal(isKeyboardClick({ detail: 1, pointerType }), false)
  }
})

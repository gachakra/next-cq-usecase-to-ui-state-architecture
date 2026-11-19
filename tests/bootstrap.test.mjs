import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('bootstrap uses Next and React without CQ/TanStack implementation', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.ok(pkg.dependencies.next)
  assert.ok(pkg.dependencies.react)
  assert.ok(pkg.dependencies['react-dom'])
  assert.equal(pkg.dependencies['@tanstack/react-query'], undefined)
})

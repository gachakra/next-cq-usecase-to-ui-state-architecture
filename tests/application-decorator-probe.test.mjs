import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

test('diagnostic: real Next production and development decorator execution', { timeout: 420_000 }, () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/diagnostics/application-decorator-probe.mjs', import.meta.url))], {
    encoding: 'utf8', timeout: 400_000, maxBuffer: 12 * 1024 * 1024,
  })
  console.log(result.stdout)
  if (result.stderr) console.log(result.stderr)
  assert.equal(result.status, 0, result.error?.message ?? 'diagnostic failed')
})

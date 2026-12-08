import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// 一時的な CI evidence 取得用。比較 Build が終わったら通常 suite から外す。
// Application の本来の Production Build は既存 CI が別途実行する。
test('diagnostic: isolated standard decorator compiler matrix', { timeout: 450_000 }, () => {
  const run = spawnSync(process.execPath, [
    fileURLToPath(new URL('../scripts/diagnostics/standard-method-decorator-probe.mjs', import.meta.url)),
    '--loader-comparison',
  ], { encoding: 'utf8', timeout: 430_000, maxBuffer: 8 * 1024 * 1024 })
  console.log(run.stdout)
  if (run.stderr) {
    console.log(run.stderr)
  }
  assert.equal(run.status, 0, run.error?.message ?? 'diagnostic runner did not finish')
  assert.match(run.stdout, /NE_PROBE_MATRIX/)
})

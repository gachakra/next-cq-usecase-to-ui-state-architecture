import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// 一時的な実製品 Route の検証。通常 CI の fresh checkout のみで実行する。
test('Create UI product-route browser probe', { skip: !process.env.CI, timeout: 300_000 }, () => {
  const path = fileURLToPath(new URL('../scripts/diagnostics/plan-create-browser-probe.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [path], { stdio: 'inherit', timeout: 290_000 })
  assert.equal(result.status, 0, 'browser probe')
})

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// 一時的な実製品 Route の検証。通常 CI の fresh checkout のみで実行する。
test('Query Watcher product-route browser probe', { skip: !process.env.CI, timeout: 480_000 }, () => {
  const path = fileURLToPath(new URL('../scripts/diagnostics/query-watcher-browser-probe.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [path], { stdio: 'inherit', timeout: 470_000 })
  assert.equal(result.status, 0, 'browser probe')
})

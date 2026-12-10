import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// 一時的な実 route の回帰確認。通常 CI の fresh checkout だけで実行する。
test('Presentation UI Support product-route browser probe', { skip: !process.env.CI, timeout: 480_000 }, () => {
  const path = fileURLToPath(new URL('../scripts/diagnostics/presentation-ui-support-browser-probe.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [path], { stdio: 'inherit', timeout: 470_000 })
  assert.equal(result.status, 0, 'browser probe')
})

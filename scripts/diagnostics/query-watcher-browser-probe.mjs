import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const require = createRequire(import.meta.url)
const nextBin = require.resolve('next/dist/bin/next')
const dist = join(root, '.next')
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }
const browser = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(path => path && existsSync(path))
assert.ok(browser, 'Chrome is required for this probe')
assert.ok(!existsSync(dist), 'probe requires a fresh isolated checkout without .next')

async function poll(fn, label, timeout = 35_000) {
  const deadline = Date.now() + timeout
  let lastError
  while (Date.now() < deadline) {
    try {
      const value = await fn()
      if (value) {
        return value
      }
    }
    catch (error) {
      lastError = error
    }
    await delay(100)
  }
  throw new Error('Timeout: ' + label, { cause: lastError })
}

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const port = server.address().port
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  return port
}

function installProbe() {
  // 実 HTTP Provider / Query / Watcher を通す。GET failure と応答待機だけ browser 内で制御する。
  const originalFetch = window.fetch.bind(window)
  const probe = window.__queryProbe = { requests: [] }
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href)
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (url.origin !== location.origin || url.pathname !== '/api/travel-plans' || method !== 'GET') {
      return originalFetch(input, init)
    }
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined)
    const record = { aborted: false, status: null, release: null }
    signal?.addEventListener('abort', () => { record.aborted = true }, { once: true })
    probe.requests.push(record)
    const failed = await new Promise(resolve => { record.release = resolve })
    if (failed) {
      record.status = 503
      // 失敗は診断用の注入。Application / HTTP translation は実装そのものを使用する。
      return Response.json({ message: 'diagnostic-only failure' }, { status: 503 })
    }
    const response = await originalFetch(input, init)
    record.status = response.status
    return response
  }
}

async function browserProbe(base, mode) {
  const profile = mkdtempSync(join(tmpdir(), 'ne-query-browser-'))
  const chrome = spawn(browser, [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' })
  let socket
  try {
    const port = await poll(() => existsSync(join(profile, 'DevToolsActivePort'))
        && readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0], 'Chrome port')
    const endpoint = 'http://127.0.0.1:' + port
    const target = await poll(async () => (await fetch(endpoint + '/json/list').then(response => response.json()))
        .find(page => page.type === 'page' && page.url === 'about:blank'), 'Chrome target')
    socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', reject, { once: true })
    })

    // 一度に一つの CDP request を実行し、自分が発行した整数 ID と一致する応答だけを受理する。
    let sequence = 0
    function command(method, params = {}) {
      const id = ++sequence
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.removeEventListener('message', receive)
          reject(new Error('CDP timeout: ' + method))
        }, 15_000)

        function receive(event) {
          let message
          try {
            message = JSON.parse(event.data)
          }
          catch {
            return
          }
          if (!message || typeof message !== 'object'
              || !Number.isSafeInteger(message.id) || message.id !== id) {
            return
          }

          clearTimeout(timer)
          socket.removeEventListener('message', receive)
          if (message.error) {
            reject(new Error('CDP ' + method + ': ' + message.error.message))
          }
          else {
            resolve(message.result)
          }
        }
        socket.addEventListener('message', receive)
        socket.send(JSON.stringify({ id, method, params }))
      })
    }

    async function evaluate(fn, ...args) {
      const expression = '(' + fn.toString() + ')(' + args.map(value => JSON.stringify(value)).join(',') + ')'
      const response = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (response.exceptionDetails) {
        throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
      }
      return response.result.value
    }

    async function viewport(width, height) {
      await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      await poll(() => evaluate((w, h) => innerWidth === w && innerHeight === h, width, height), 'viewport')
    }

    async function key(name, code) {
      await command('Input.dispatchKeyEvent', {
        type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code,
        ...(name === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}),
      })
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code })
    }

    const retryButton = 'main button[aria-disabled]'
    const refreshButton = 'button[aria-label="旅行プラン一覧を更新"]'
    const closeButton = '.Toastify__toast button[aria-label="通知を閉じる"]'
    const notice = '.Toastify__toast'
    const pending = () => evaluate(() => !!document.querySelector('[data-pending="true"]'))
    const noticeCount = () => evaluate(selector => document.querySelectorAll(selector).length, notice)
    const waitNotices = count => poll(async () => await noticeCount() === count, mode + ' notices ' + count)
    const waitFocus = selector => poll(() => evaluate(s => document.activeElement === document.querySelector(s), selector), mode + ' focus ' + selector)

    async function waitRequest(index) {
      await poll(() => evaluate(i => typeof window.__queryProbe?.requests[i]?.release === 'function', index), mode + ' GET ' + index)
      await poll(pending, mode + ' loading ' + index)
    }

    async function release(index, failed) {
      await evaluate((i, fail) => window.__queryProbe.requests[i].release(fail), index, failed)
      await poll(async () => !(await pending()), mode + ' settled ' + index)
      assert.equal(await evaluate(i => window.__queryProbe.requests[i].status, index), failed ? 503 : 200)
    }

    async function keyboardClick(selector) {
      await evaluate(s => document.querySelector(s).focus(), selector)
      await waitFocus(selector)
      await key('Enter', 13)
    }

    async function closeNotice() {
      const count = await noticeCount()
      await keyboardClick(closeButton)
      await waitNotices(count - 1)
    }

    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installProbe.toString() + ')()' })
    await command('Emulation.setFocusEmulationEnabled', { enabled: true })
    await command('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' })
    await command('Emulation.setLocaleOverride', { locale: 'ja-JP' })
    await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    await viewport(390, 844)
    await command('Page.navigate', { url: base + '/' })
    await waitRequest(0)
    await release(0, true)
    await waitNotices(1)
    await poll(() => evaluate(s => !!document.querySelector(s), retryButton), mode + ' home retry')
    assert.ok(await evaluate(() => document.querySelector('main [role="alert"]')?.textContent.includes('読み込みに失敗')))
    await keyboardClick(retryButton)
    await waitRequest(1)
    assert.equal(await evaluate(s => document.querySelector(s).getAttribute('aria-disabled'), retryButton), 'true')
    await release(1, true)
    await waitNotices(1)
    await waitFocus(retryButton)
    await closeNotice()
    await waitFocus(retryButton)
    await keyboardClick(retryButton)
    await waitRequest(2)
    await release(2, false)
    await waitFocus('main h2')
    assert.equal(await noticeCount(), 0)
    assert.ok(await evaluate(() => !document.querySelector('main [role="alert"]')))
    // 日付による対象の有無は実 GET の fixture と現在の JST 暦日に従う。
    assert.ok(await evaluate(() => document.querySelector('main [role="status"]')?.textContent.length > 0))
    console.log('NE_QUERY_WATCHER', mode, 'Home initial failure / retry / active notice reuse / close / focus / success passed')

    await keyboardClick('main a[href="/travel-plans"]')
    await poll(() => evaluate(() => location.pathname === '/travel-plans' && document.querySelector('h1')?.textContent === '旅行プラン一覧'), mode + ' list route')
    await waitRequest(3)
    await release(3, true)
    await waitNotices(1)
    await keyboardClick(refreshButton)
    await waitRequest(4)
    assert.ok(await evaluate(s => document.querySelector(s).disabled, refreshButton))
    assert.ok(await evaluate(() => !!document.querySelector('[data-pending="true"] [inert]')))
    await release(4, true)
    await waitNotices(2)
    await closeNotice()
    await waitFocus(refreshButton)
    await closeNotice()
    await waitFocus(refreshButton)
    await keyboardClick(refreshButton)
    await waitRequest(5)
    await release(5, false)
    await waitFocus(refreshButton)
    await poll(() => evaluate(() => document.querySelectorAll('main ul[aria-label="旅行プラン"] li').length > 0), mode + ' list cards')
    const cards = await evaluate(() => document.querySelectorAll('main ul[aria-label="旅行プラン"] li').length)
    await keyboardClick(refreshButton)
    await waitRequest(6)
    assert.equal(await evaluate(() => document.querySelectorAll('main ul[aria-label="旅行プラン"] li').length), cards)
    // Header は取得中も操作可能。遷移で中断された旧 GET の失敗は通知されない。
    await keyboardClick('header a[href="/"]')
    await poll(() => evaluate(() => location.pathname === '/' && document.querySelector('h1')?.textContent === 'ホーム'), mode + ' home route')
    await waitRequest(7)
    assert.ok(await evaluate(() => window.__queryProbe.requests[6].aborted))
    await evaluate(() => window.__queryProbe.requests[6].release(true))
    await release(7, false)
    assert.equal(await noticeCount(), 0)
    console.log('NE_QUERY_WATCHER', mode, 'List failure per ID / close / focus / refresh / retained cards / route abort passed')
  }
  finally {
    socket?.close()
    chrome.kill()
    await delay(500)
    rmSync(profile, { recursive: true, force: true })
  }
}

async function runServer(mode) {
  const port = await freePort()
  const base = 'http://127.0.0.1:' + port
  const server = spawn(process.execPath, [nextBin, mode === 'production' ? 'start' : 'dev', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'],
  })
  let log = ''
  server.stdout.on('data', data => { log += data })
  server.stderr.on('data', data => { log += data })
  try {
    await poll(async () => (await fetch(base + '/', { signal: AbortSignal.timeout(20_000) })).ok,
        mode + ' server', 90_000)
    await browserProbe(base, mode)
  }
  catch (error) {
    console.log(log.replaceAll(root, '<repo>').split('\n').slice(-25).join('\n'))
    throw error
  }
  finally {
    server.kill('SIGTERM')
    await delay(1500)
    if (server.exitCode === null) {
      server.kill('SIGKILL')
    }
  }
}

try {
  const build = spawnSync(process.execPath, [nextBin, 'build'], {
    cwd: root, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024,
  })
  if (build.status !== 0) {
    console.log(((build.stdout ?? '') + '\n' + (build.stderr ?? '')).replaceAll(root, '<repo>'))
  }
  assert.equal(build.status, 0, 'production build')
  await runServer('production')
  await runServer('development')
}
finally {
  rmSync(dist, { recursive: true, force: true })
}

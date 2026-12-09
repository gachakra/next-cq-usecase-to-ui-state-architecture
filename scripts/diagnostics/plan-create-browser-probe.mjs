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
  // Browser にだけ挿入する測定用 instrumentation。アプリの route や API を変更しない。
  const originalFetch = window.fetch.bind(window)
  const probe = window.__planCreateProbe = {
    posts: [], failNext: true, holdPost: true, releasePost: null,
    holdList: false, releaseList: null, gaps: [],
  }
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href)
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (url.origin !== location.origin || url.pathname !== '/api/travel-plans') {
      return originalFetch(input, init)
    }

    if (method === 'POST') {
      const record = { body: JSON.parse(init.body), status: null, traceId: null }
      probe.posts.push(record)
      const fail = probe.failNext
      probe.failNext = false
      // 最初だけ実 API に不正 DTO を送り、HTTP 422 を返させる。再送は変更しない。
      const response = await originalFetch(input, fail ? { ...init, body: '{}' } : init)
      record.status = response.status
      record.traceId = response.headers.get('x-trace-id')
      if (probe.holdPost) {
        probe.holdPost = false
        await new Promise(resolve => { probe.releasePost = resolve })
      }
      return response
    }

    const response = await originalFetch(input, init)
    if (method === 'GET' && probe.holdList) {
      probe.holdList = false
      await new Promise(resolve => { probe.releaseList = resolve })
    }
    return response
  }
}

async function browserProbe(base, mode) {
  const profile = mkdtempSync(join(tmpdir(), 'ne-create-browser-'))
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
      await command('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code })
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code })
    }

    async function fill(selector, value) {
      await evaluate((selector, value) => {
        const input = document.querySelector(selector)
        const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
      }, selector, value)
      await delay(50)
    }

    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installProbe.toString() + ')()' })
    await command('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' })
    await command('Emulation.setLocaleOverride', { locale: 'ja-JP' })
    await viewport(1440, 1000)
    await command('Page.navigate', { url: base + '/travel-plans/new?region=chugoku&region=unknown&region=chugoku&region=kansai' })
    await poll(() => evaluate(() => document.readyState === 'complete'
        && document.querySelector('input[maxlength="80"]')?.value === '中国・関西への旅'), mode + ' URL prefill')
    await poll(() => evaluate(() => {
      const input = document.querySelector('[role="combobox"]')
      if (!input) {
        return false
      }
      input.focus()
      input.click()
      return input.getAttribute('aria-expanded') === 'true'
    }), mode + ' hydration and picker')
    await key('ArrowDown', 40)
    await key('Enter', 13)
    assert.deepEqual(await evaluate(() => Array.from(document.querySelectorAll('ul[aria-label="選択した地域"] li span')).map(node => node.textContent)),
        ['中国', '関西', '北海道'])
    assert.equal(await evaluate(() => document.querySelector('input[maxlength="80"]').value), '中国・関西への旅')

    assert.equal(await evaluate(() => document.querySelector('button[type="submit"]').disabled), true)
    await evaluate(() => document.querySelector('form').dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true })))
    assert.equal(await evaluate(() => window.__planCreateProbe.posts.length), 0)

    await fill('input[maxlength="80"]', '  CI browser の旅  ')
    await fill('input[type="date"][required]', '2027-04-13')
    await fill('input[type="date"]:not([required])', '2027-04-10')
    assert.deepEqual(await evaluate(() => Array.from(document.querySelectorAll('input[type="date"]')).map(input => input.value)),
        ['2027-04-10', '2027-04-13'])
    await fill('input[type="date"]:not([required])', '')
    await fill('textarea', ' 海辺の説明 ')
    await evaluate(() => Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'ハイライトを追加').click())
    await poll(() => evaluate(() => !!document.querySelector('fieldset fieldset input')), mode + ' highlight row')
    assert.equal(await evaluate(() => document.querySelector('button[type="submit"]').disabled), true)
    await fill('fieldset fieldset input', ' 海岸 ')
    await poll(() => evaluate(() => !document.querySelector('button[type="submit"]').disabled), mode + ' valid form')

    for (const [width, height] of [[390, 844], [320, 844]]) {
      await viewport(width, height)
      assert.equal(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, mode + ' narrow width')
    }
    await viewport(390, 844)
    await evaluate(() => {
      const submit = document.querySelector('button[type="submit"]')
      submit.focus()
      submit.click()
    })
    await poll(() => evaluate(() => document.querySelector('dialog:modal') !== null
        && window.__planCreateProbe.posts[0]?.status === 422
        && !!window.__planCreateProbe.releasePost), mode + ' held 422')
    await evaluate(() => {
      const form = document.querySelector('form')
      form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
    })
    assert.equal(await evaluate(() => window.__planCreateProbe.posts.length), 1)
    assert.equal(await evaluate(() => document.documentElement.style.overflow), 'hidden')
    await key('Tab', 9)
    await key('Escape', 27)
    assert.equal(await evaluate(() => document.activeElement === document.querySelector('dialog:modal')), true)
    const link = await evaluate(() => {
      const rect = document.querySelector('header nav a').getBoundingClientRect()
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    })
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...link, button: 'left', clickCount: 1 })
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...link, button: 'left', clickCount: 1 })
    assert.equal(await evaluate(() => location.pathname), '/travel-plans/new')

    for (const height of [180, 145]) {
      await viewport(390, height)
      const layout = await evaluate(() => {
        const status = document.querySelector('dialog [role="status"]').getBoundingClientRect()
        return { top: status.top, bottom: status.bottom, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth }
      })
      assert.ok(layout.top >= 0 && layout.bottom <= layout.height && !layout.overflow, mode + ' short modal')
    }
    await viewport(390, 844)
    await evaluate(() => window.__planCreateProbe.releasePost())
    await poll(() => evaluate(() => !document.querySelector('dialog:modal')
        && !document.querySelector('button[type="submit"]').disabled
        && Array.from(document.querySelectorAll('[role="alert"]')).some(node => node.textContent.includes('旅行プランの入力内容を確認してください。'))), mode + ' recover 422')
    assert.equal(await evaluate(() => document.activeElement === document.querySelector('button[type="submit"]')), true)
    assert.equal(await evaluate(() => document.documentElement.style.overflow), '')
    assert.equal(await evaluate(() => document.querySelector('input[maxlength="80"]').value), '  CI browser の旅  ')
    assert.equal(await evaluate(() => document.querySelector('textarea').value), ' 海辺の説明 ')
    assert.equal(await evaluate(() => document.querySelector('fieldset fieldset input').value), ' 海岸 ')
    assert.ok(await evaluate(() => window.__planCreateProbe.posts[0].traceId))

    await evaluate(() => {
      window.__planCreateProbe.holdPost = true
      window.__planCreateProbe.releasePost = null
      document.querySelector('button[type="submit"]').click()
    })
    await poll(() => evaluate(() => window.__planCreateProbe.posts[1]?.status === 201
        && !!window.__planCreateProbe.releasePost && !!document.querySelector('dialog:modal')), mode + ' held 201')
    const posts = await evaluate(() => window.__planCreateProbe.posts)
    assert.equal(posts.length, 2)
    assert.deepEqual(posts[1].body.destination_region_ids, ['chugoku', 'kansai', 'hokkaido'])
    assert.equal(posts[1].body.end_date, null)
    assert.deepEqual(posts[1].body.highlights, [' 海岸 '])
    await evaluate(() => {
      const probe = window.__planCreateProbe
      probe.holdList = true
      function observe() {
        if (location.pathname !== '/travel-plans/new') {
          return
        }
        if (!document.querySelector('dialog:modal')) {
          probe.gaps.push('unblocked before route switch')
        }
        requestAnimationFrame(observe)
      }
      requestAnimationFrame(observe)
      probe.releasePost()
    })
    await poll(() => evaluate(() => location.pathname === '/travel-plans'
        && document.querySelector('h1')?.textContent === '旅行プラン一覧'
        && !document.querySelector('dialog:modal')), mode + ' route switch')
    assert.deepEqual(await evaluate(() => window.__planCreateProbe.gaps), [])
    await poll(() => evaluate(() => !!window.__planCreateProbe.releaseList), mode + ' independent GET')
    assert.ok(await evaluate(() => document.body.textContent.includes('旅行プランを読み込んでいます…')))
    assert.ok(await evaluate(() => document.body.textContent.includes('旅行プランを作成しました。')))
    await evaluate(() => window.__planCreateProbe.releaseList())
    await poll(() => evaluate(() => document.body.textContent.includes('CI browser の旅')), mode + ' created plan from GET')
    assert.equal(await evaluate(() => window.__planCreateProbe.posts.length), 2)
    console.log('NE_CREATE_BROWSER', mode, 'prefill, picker, dates, validity, 422+trace+focus, 201+GET, duplicate guard, native modal, short and narrow layout, route gap: passed')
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
    await poll(async () => (await fetch(base + '/travel-plans/new', { signal: AbortSignal.timeout(20_000) })).ok,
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

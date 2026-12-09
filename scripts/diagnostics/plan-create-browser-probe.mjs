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
    holdRoute: false,
    routeRequests: 0, routeReleases: [], successNotices: new Set(),
    navigationAttempts: 0,
  }
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href)
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (url.origin === location.origin && url.pathname === '/travel-plans'
        && probe.holdRoute) {
      probe.routeRequests += 1
      await new Promise(resolve => probe.routeReleases.push(resolve))
    }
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
      await command('Input.dispatchKeyEvent', {
        type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code,
        ...(name === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}),
      })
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


    // P2 の再現は DOM value の直接変更だけで代替しない。
    // UA shadow tree の month segment 位置を取得し、実 pointer / key 入力を送る。
    async function focusMonth(selector) {
      await evaluate(selector => {
        document.querySelector(selector).scrollIntoView({ block: 'center' })
      }, selector)
      const documentNode = await command('DOM.getDocument', { depth: 0 })
      const { nodeId } = await command('DOM.querySelector', { nodeId: documentNode.root.nodeId, selector })
      const { node } = await command('DOM.describeNode', { nodeId, depth: -1, pierce: true })
      function* walk(value) {
        yield value
        for (const child of [...(value.children ?? []), ...(value.shadowRoots ?? [])]) {
          yield* walk(child)
        }
      }
      const month = Array.from(walk(node)).find(child => child.attributes?.includes('-webkit-datetime-edit-month-field'))
      assert.ok(month, 'native date month segment in UA shadow tree')
      const { model } = await command('DOM.getBoxModel', { backendNodeId: month.backendNodeId })
      const quad = model.content
      const point = { x: (quad[0] + quad[4]) / 2, y: (quad[1] + quad[5]) / 2 }
      await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
      await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
      assert.ok(await evaluate(selector => document.activeElement === document.querySelector(selector), selector))
    }

    const dates = () => evaluate(() => Array.from(document.querySelectorAll('input[type="date"]')).map(input => input.value))
    const start = 'input[type="date"][required]'
    const end = 'input[type="date"]:not([required])'

    async function openCreate(query = '') {
      await command('Page.navigate', { url: base + '/travel-plans/new' + query })
      await poll(() => evaluate(() => document.readyState === 'complete'
          && !!document.querySelector('[role="combobox"]')), mode + ' route')
      await poll(() => evaluate(() => {
        const input = document.querySelector('[role="combobox"]')
        input.focus()
        input.click()
        return input.getAttribute('aria-expanded') === 'true'
      }), mode + ' hydration')
    }

    async function pickerVisibility(width, height, arrow, expected) {
      await viewport(width, height)
      await openCreate('?probePicker=' + height + arrow)
      // 短高の再現だけ検索欄を下端に寄せる。通常高では自然な配置を使う。
      if (height === 390) {
        await evaluate(() => {
          const input = document.querySelector('[role="combobox"]')
          const rect = input.getBoundingClientRect()
          window.scrollBy({ top: rect.bottom - innerHeight + 3, behavior: 'instant' })
        })
        const before = await evaluate(() => {
          const input = document.querySelector('[role="combobox"]')
          return { bottom: input.getBoundingClientRect().bottom, height: innerHeight }
        })
        assert.ok(Math.abs(before.bottom - before.height + 3) <= 2, 'reproduced viewport setup ' + JSON.stringify(before))
      }
      await key(arrow, arrow === 'ArrowDown' ? 40 : 38)
      const layout = await evaluate(() => {
        const input = document.querySelector('[role="combobox"]')
        const option = document.getElementById(input.getAttribute('aria-activedescendant'))
        const popup = option.closest('[role="listbox"]').parentElement
        const rect = option.getBoundingClientRect()
        const clip = popup.getBoundingClientRect()
        const header = document.querySelector('header').getBoundingClientRect()
        return {
          label: option.textContent,
          focused: document.activeElement === input,
          top: rect.top, bottom: rect.bottom,
          headerBottom: header.bottom, viewport: innerHeight,
          clipTop: clip.top + popup.clientTop,
          clipBottom: clip.top + popup.clientTop + popup.clientHeight,
          hit: document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === option,
        }
      })
      assert.equal(layout.label, expected)
      assert.ok(layout.focused && layout.hit && layout.top >= layout.headerBottom - 1
          && layout.bottom <= layout.viewport + 1 && layout.top >= layout.clipTop - 1
          && layout.bottom <= layout.clipBottom + 1, 'active candidate visibility ' + JSON.stringify(layout))
      await key('Enter', 13)
      assert.equal(await evaluate(() => document.querySelector('ul[aria-label="選択した地域"] li span')?.textContent), expected)
      assert.ok(await evaluate(() => document.activeElement === document.querySelector('[role="combobox"]')))
      console.log('NE_CREATE_PICKER_VIEWPORT', mode, width, height, arrow, JSON.stringify(layout))
    }

    async function dateEditing(submitFocused) {
      await viewport(1440, 1000)
      await openCreate('?region=kansai&probeDate=' + (submitFocused ? 'submit' : 'blur'))
      // Hydration 確認用に開いた候補を閉じ、日付欄の pointer 操作を妨げない。
      await key('Escape', 27)
      assert.equal(await evaluate(() => document.querySelector('[role="combobox"]').getAttribute('aria-expanded')), 'false')
      await fill(start, '2027-04-20')
      await fill(end, '2027-05-10')
      assert.deepEqual(await dates(), ['2027-04-20', '2027-05-10'])
      await focusMonth(end)
      await key('ArrowDown', 40)
      assert.deepEqual(await dates(), ['2027-04-20', '2027-04-10'])
      await key('ArrowDown', 40)
      assert.deepEqual(await dates(), ['2027-04-20', '2027-03-10'])
      assert.ok(await evaluate(() => !document.querySelector('button[type="submit"]').disabled))
      if (!submitFocused) {
        await evaluate(() => document.querySelector('textarea').focus())
        assert.deepEqual(await dates(), ['2027-03-10', '2027-04-20'])
      }
      await evaluate(() => {
        const probe = window.__planCreateProbe
        probe.failNext = false
        probe.holdPost = true
        probe.holdRoute = false
      })
      if (submitFocused) {
        assert.ok(await evaluate(selector => document.activeElement === document.querySelector(selector), end))
        // requestSubmit は blur なしの submit 境界を再現する。日付編集自体は実 key。
        await evaluate(() => document.querySelector('form').requestSubmit())
      }
      else {
        await evaluate(() => document.querySelector('button[type="submit"]').click())
      }
      await poll(() => evaluate(() => window.__planCreateProbe.posts[0]?.status === 201
          && !!window.__planCreateProbe.releasePost), mode + ' actual date POST')
      const posts = await evaluate(() => window.__planCreateProbe.posts)
      assert.equal(posts.length, 1)
      assert.equal(posts[0].body.start_date, '2027-03-10')
      assert.equal(posts[0].body.end_date, '2027-04-20')
      assert.deepEqual(await dates(), ['2027-03-10', '2027-04-20'])
      await evaluate(() => window.__planCreateProbe.releasePost())
      await poll(() => evaluate(() => location.pathname === '/travel-plans'
          && document.querySelector('h1')?.textContent === '旅行プラン一覧'), mode + ' list')
      console.log('NE_CREATE_DATE_COMMIT', mode, submitFocused ? 'submit without blur' : 'blur then submit', 'native month ArrowDown x2 / 201 / DTO passed')
    }

    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installProbe.toString() + ')()' })
    await command('Emulation.setFocusEmulationEnabled', { enabled: true })
    await command('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' })
    await command('Emulation.setLocaleOverride', { locale: 'ja-JP' })
    await pickerVisibility(390, 390, 'ArrowDown', '北海道')
    await pickerVisibility(390, 390, 'ArrowUp', '沖縄')
    await pickerVisibility(390, 844, 'ArrowUp', '沖縄')
    await dateEditing(false)
    await dateEditing(true)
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

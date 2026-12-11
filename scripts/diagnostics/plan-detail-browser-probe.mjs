import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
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
      assert.ok(await evaluate(() => document.querySelector('[data-pending="true"] [role="status"]')?.textContent.includes('旅行プランを読み込んでいます…')))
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
    assert.equal(await evaluate(() => document.querySelector('header nav a[aria-current="page"]')?.getAttribute('href')), '/travel-plans')
    await keyboardClick(refreshButton)
    await waitRequest(4)
    assert.ok(await evaluate(s => document.querySelector(s).disabled, refreshButton))
    assert.ok(await evaluate(() => !!document.querySelector('[data-pending="true"] [inert]')))
    await evaluate(() => document.querySelector('header nav a[href="/"]').focus())
    await release(4, true)
    await waitNotices(2)
    await waitFocus('header nav a[href="/"]')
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
    assert.equal(await evaluate(() => document.querySelector('header nav a[aria-current="page"]')?.getAttribute('href')), '/')
    console.log('NE_QUERY_WATCHER', mode, 'List failure per ID / close / focus / refresh / retained cards / route abort passed')
  }
  finally {
    socket?.close()
    chrome.kill()
    await delay(500)
    rmSync(profile, { recursive: true, force: true })
  }
}

function installCreateProbe() {
  // Browser にだけ挿入する測定用 instrumentation。アプリの route や API を変更しない。
  const originalFetch = window.fetch.bind(window)
  const probe = window.__planCreateProbe = {
    posts: [], failNext: true, holdPost: true, releasePost: null,
    holdList: false, releaseList: null, gaps: [],
    holdRoute: new URL(location.href).searchParams.has('probeRecovery'),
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

async function createBrowserProbe(base, mode) {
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

    async function checkErrorToast() {
      const message = '旅行プランの入力内容を確認してください。'
      await delay(2800)
      assert.ok(await evaluate(message => Array.from(document.querySelectorAll('[role="alert"]'))
          .some(node => node.textContent.includes(message)), message), 'Error remains after success timeout')

      for (const [width, height] of [[1440, 1000], [390, 844], [390, 180], [390, 145]]) {
        await viewport(width, height)
        await key('Tab', 9)
        // Viewport の resize と Header の ResizeObserver / scroll が反映されるまで
        // 同一の可視性条件を観測する。一度の focus / scroll 後に再操作はしない。
        await evaluate(async message => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const toast = Array.from(document.querySelectorAll('[role="alert"]'))
              .find(node => node.textContent.includes(message))
          const close = toast.querySelector('button[aria-label="通知を閉じる"]')
          close.focus({ preventScroll: true })
          close.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }, message)
        let layout
        try {
          await poll(async () => {
            layout = await evaluate(message => {
              const toast = Array.from(document.querySelectorAll('[role="alert"]'))
                  .find(node => node.textContent.includes(message))
              const close = toast.querySelector('button[aria-label="通知を閉じる"]')
              const stack = toast.closest('.Toastify__toast-container')
              const bounds = close.getBoundingClientRect()
              const scrollport = stack.getBoundingClientRect()
              const style = getComputedStyle(close)
              const padding = getComputedStyle(stack)
              return {
                focus: document.activeElement === close && close.matches(':focus-visible'),
                outline: style.outlineWidth, offset: style.outlineOffset,
                width: bounds.width, height: bounds.height,
                fits: bounds.left >= scrollport.left - 1 && bounds.right <= scrollport.right + 1
                    && bounds.top >= scrollport.top - 1 && bounds.bottom <= scrollport.bottom + 1,
                paddingBlock: padding.paddingTop, paddingInline: padding.paddingLeft,
                stackWidth: scrollport.width,
                availableWidth: document.documentElement.clientWidth,
                bounds: bounds.toJSON(), scrollport: scrollport.toJSON(),
                scrollTop: stack.scrollTop, viewportHeight: innerHeight,
              }
            }, message)
            return layout.focus && layout.width >= 44 && layout.height >= 44 && layout.fits
          }, mode + ' stable Toast Close geometry', 3000)
        }
        catch (error) {
          throw new Error('Toast Close geometry ' + JSON.stringify(layout), { cause: error })
        }
        assert.ok(layout.focus && layout.width >= 44 && layout.height >= 44 && layout.fits,
            'Toast Close geometry ' + JSON.stringify(layout))
        assert.equal(layout.outline, '3px')
        assert.equal(layout.offset, height <= 180 ? '-3px' : '0px')
        assert.equal(layout.paddingBlock, height <= 180 ? '0px' : '4px')
        assert.equal(layout.paddingInline, width <= 480 ? '0px' : '4px')
        assert.equal(layout.stackWidth, width <= 480 ? layout.availableWidth : 320)
      }
      await viewport(390, 844)
      const focused = await evaluate(() => {
        const close = document.querySelector('.Toastify__toast[role="alert"] button[aria-label="通知を閉じる"]')
        close.focus({ preventScroll: true })
        close.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        const events = window.__planCreateProbe.closeEvents = []
        for (const type of ['keydown', 'keypress', 'keyup', 'click']) {
          close.addEventListener(type, event => events.push({ type, key: event.key, detail: event.detail }))
        }
        return document.activeElement === close
      })
      assert.ok(focused, 'Error Close focused after resize')
      await key('Enter', 13)
      console.log('NE_CREATE_CLOSE_EVENTS', mode, JSON.stringify(await evaluate(() => window.__planCreateProbe.closeEvents)))
      await poll(() => evaluate(message => !Array.from(document.querySelectorAll('[role="alert"]'))
          .some(node => node.textContent.includes(message)), message), mode + ' Error close')
      assert.ok(await evaluate(() => document.activeElement === document.querySelector('button[type="submit"]')))
    }

    async function touchPicker() {
      await viewport(390, 844)
      await command('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
      const point = await evaluate(() => {
        const input = document.querySelector('[role="combobox"]')
        input.scrollIntoView({ block: 'center' })
        const rect = input.getBoundingClientRect()
        return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }
      })
      await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      await command('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await poll(() => evaluate(() => document.querySelector('[role="combobox"]').getAttribute('aria-expanded') === 'true'), mode + ' touch open')
      const start = await evaluate(() => {
        const list = document.querySelector('[role="listbox"]')
        const popup = list.parentElement
        const rect = popup.getBoundingClientRect()
        return { x: Math.round(rect.x + rect.width / 2), y: Math.round(Math.min(rect.bottom, innerHeight) - 40) }
      })
      await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
      for (let step = 1; step <= 5; step += 1) {
        await command('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x, y: start.y - step * 25 }] })
        await delay(35)
      }
      await command('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await poll(() => evaluate(() => (document.querySelector('[role="listbox"]')?.parentElement.scrollTop ?? 0) > 0), mode + ' touch scroll')
      assert.equal(await evaluate(() => document.querySelectorAll('ul[aria-label="選択した地域"] li').length), 0)
      await delay(500)
      const option = await evaluate(() => {
        const list = document.querySelector('[role="listbox"]')
        const popup = list.parentElement.getBoundingClientRect()
        for (const node of list.querySelectorAll('[role="option"]')) {
          const rect = node.getBoundingClientRect()
          const x = Math.round(rect.x + rect.width / 2)
          const y = Math.round(rect.y + rect.height / 2)
          if (y > popup.top && y < popup.bottom && y < innerHeight && document.elementFromPoint(x, y) === node) {
            return { x, y, label: node.textContent }
          }
        }
        return null
      })
      assert.ok(option, 'visible touch candidate')
      const touch = { x: option.x, y: option.y }
      await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] })
      await command('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      assert.equal(await evaluate(() => document.querySelectorAll('ul[aria-label="選択した地域"] li').length), 0)
      await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] })
      await command('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await poll(() => evaluate(label => document.querySelector('ul[aria-label="選択した地域"] li span')?.textContent === label, option.label), mode + ' touch select')
      assert.equal(await evaluate(() => document.querySelector('[role="combobox"]').getAttribute('aria-expanded')), 'false')
      await command('Emulation.setTouchEmulationEnabled', { enabled: false })
      console.log('NE_CREATE_TOUCH', mode, 'native touch scroll, cancel and tap passed')
    }

    async function navigationRecovery(retry) {
      await command('Page.navigate', { url: base + '/travel-plans/new?probeRecovery=' + (retry ? 'retry' : 'late') })
      await poll(() => evaluate(() => location.search.includes('probeRecovery')
          && document.readyState === 'complete' && !!document.querySelector('[role="combobox"]')), mode + ' recovery route')
      await poll(() => evaluate(() => {
        const input = document.querySelector('[role="combobox"]')
        input.focus()
        input.click()
        return input.getAttribute('aria-expanded') === 'true'
      }), mode + ' recovery hydration')
      if (!retry) {
        await touchPicker()
      }
      else {
        await key('ArrowDown', 40)
        await key('Enter', 13)
      }
      await fill('input[maxlength="80"]', retry ? 'Recovery retry の旅' : 'Recovery late の旅')
      await fill('input[type="date"][required]', '2027-04-10')
      await poll(() => evaluate(() => !document.querySelector('button[type="submit"]').disabled), mode + ' recovery form valid')
      await evaluate(() => {
        const probe = window.__planCreateProbe
        probe.failNext = false
        probe.holdPost = false
        probe.holdList = true
        const observer = new MutationObserver(() => {
          for (const node of document.querySelectorAll('.Toastify__toast[role="status"]')) {
            if (node.textContent.includes('旅行プランを作成しました。')) {
              probe.successNotices.add(node)
            }
          }
        })
        observer.observe(document.body, { subtree: true, childList: true })
        const submit = document.querySelector('button[type="submit"]')
        submit.focus()
        const form = document.querySelector('form')
        form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
        form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
      })
      await poll(() => evaluate(() => window.__planCreateProbe.posts[0]?.status === 201
          && !!document.querySelector('dialog:modal') && window.__planCreateProbe.routeRequests > 0), mode + ' held route after 201')
      const started = Date.now()
      for (let i = 0; i < 6; i += 1) {
        assert.ok(await evaluate(() => location.pathname === '/travel-plans/new'
            && !!document.querySelector('dialog:modal') && document.documentElement.style.overflow === 'hidden'))
        await delay(1000)
      }
      await poll(() => evaluate(() => !document.querySelector('dialog:modal')
          && Array.from(document.querySelectorAll('button')).some(button => button.textContent === '一覧へ移動')), mode + ' timed recovery', 25_000)
      assert.ok(Date.now() - started >= 11_000, 'not prematurely unblocked')
      assert.ok(await evaluate(() => document.body.textContent.includes('旅行プランは作成済みです。')
          && document.querySelector('button[type="submit"]').disabled
          && document.querySelector('form > fieldset').disabled
          && document.activeElement.textContent === '一覧へ移動'
          && document.documentElement.style.overflow === ''))
      await evaluate(() => {
        const form = document.querySelector('form')
        form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
      })
      assert.equal(await evaluate(() => window.__planCreateProbe.posts.length), 1)
      assert.equal(await evaluate(() => window.__planCreateProbe.successNotices.size), 1)
      if (retry) {
        await evaluate(() => Array.from(document.querySelectorAll('button')).find(button => button.textContent === '一覧へ移動').click())
        await poll(() => evaluate(() => !!document.querySelector('dialog:modal')), mode + ' retry blocks')
        assert.equal(await evaluate(() => window.__planCreateProbe.posts.length), 1)
        await delay(300)
      }
      await evaluate(() => {
        const probe = window.__planCreateProbe
        probe.holdRoute = false
        for (const resolve of probe.routeReleases.splice(0)) {
          resolve()
        }
      })
      await poll(() => evaluate(() => location.pathname === '/travel-plans'
          && document.querySelector('h1')?.textContent === '旅行プラン一覧'
          && !document.querySelector('dialog:modal')), mode + ' recovery late commit')
      await poll(() => evaluate(() => !!window.__planCreateProbe.releaseList), mode + ' recovery independent GET')
      assert.ok(await evaluate(() => document.body.textContent.includes('旅行プランを読み込んでいます…')))
      await evaluate(() => window.__planCreateProbe.releaseList())
      await poll(() => evaluate(title => document.body.textContent.includes(title), retry ? 'Recovery retry の旅' : 'Recovery late の旅'), mode + ' recovery created plan')
      assert.equal(await evaluate(() => window.__planCreateProbe.posts.length), 1)
      assert.equal(await evaluate(() => window.__planCreateProbe.successNotices.size), 1)
      assert.ok(await evaluate(() => !document.querySelector('dialog:modal') && document.documentElement.style.overflow === ''))
      console.log('NE_CREATE_RECOVERY', mode, retry ? 'retry and late commit' : 'late commit without retry', 'passed')
    }

    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installCreateProbe.toString() + ')()' })
    await command('Emulation.setFocusEmulationEnabled', { enabled: true })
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
    await evaluate(() => document.querySelector('input[type="date"]:not([required])').focus())
    await fill('input[type="date"]:not([required])', '2027-04-10')
    await evaluate(() => document.querySelector('textarea').focus())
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
    assert.equal(await evaluate(() => document.querySelector('dialog:modal')?.getAttribute('aria-label')), '旅行プランを保存しています…')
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
    await checkErrorToast()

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
    await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 820 })
    await poll(() => evaluate(() => !Array.from(document.querySelectorAll('.Toastify__toast[role="status"]'))
        .some(node => node.textContent.includes('旅行プランを作成しました。'))), mode + ' success auto close', 12_000)
    console.log('NE_CREATE_TOAST', mode, 'manual Error close, geometry, success auto-close passed')
    await navigationRecovery(false)
    await navigationRecovery(true)
    console.log('NE_CREATE_BROWSER', mode, 'prefill, picker, dates, validity, 422+trace+focus, 201+GET, duplicate guard, native modal, short and narrow layout, route gap: passed')
  }
  finally {
    socket?.close()
    chrome.kill()
    await delay(500)
    rmSync(profile, { recursive: true, force: true })
  }
}

function installDateProbe() {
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

async function dateBrowserProbe(base, mode) {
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
    await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installDateProbe.toString() + ')()' })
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

function installDetailProbe() {
  // 実ルートの HTTP Provider を使用し、待機と指定した失敗だけ browser で制御する。
  const originalFetch = window.fetch.bind(window)
  const probe = window.__detailProbe = { requests: [], todayTime: null }
  const RealDate = window.Date
  window.Date = new Proxy(RealDate, {
    construct(target, args, newTarget) {
      return Reflect.construct(target, args.length === 0 && probe.todayTime !== null
          ? [probe.todayTime] : args, newTarget)
    },
  })
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href)
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (url.origin !== location.origin || !/^\/api\/travel-plans\/[^/]+$/.test(url.pathname) || method !== 'GET') {
      return originalFetch(input, init)
    }
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined)
    const record = { path: url.pathname, aborted: false, status: null, release: null }
    signal?.addEventListener('abort', () => { record.aborted = true }, { once: true })
    probe.requests.push(record)
    const result = await new Promise(resolve => { record.release = resolve })
    const response = result === null
        ? await originalFetch(input, init)
        : Response.json(result.body ?? { message: 'diagnostic-only failure' }, { status: result.status })
    record.status = response.status
    return response
  }
}

async function detailBrowserProbe(base, mode) {
  const profile = mkdtempSync(join(tmpdir(), 'ne-detail-browser-'))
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

    const refresh = 'button[aria-label="旅行プランを更新"]'
    const loading = '[data-pending="true"]'
    const status = '[data-pending] > [role="status"]'
    const error = 'main [role="alert"]'
    const title = '#travel-plan-title'
    const edit = 'main [role="link"][aria-disabled="true"]'
    const notice = '.Toastify__toast'
    const close = '.Toastify__toast button[aria-label="通知を閉じる"]'
    const listLink = 'header nav a[href="/travel-plans"]'
    const homeLink = 'header nav a[href="/"]'
    const firstId = '019a0000-0000-7000-8000-000000000001'
    const firstTitle = '島とアートをめぐる秋休み'
    const missingId = '019a0000-0000-7000-8000-000000000099'
    const pending = () => evaluate(s => !!document.querySelector(s), loading)
    const textOf = selector => evaluate(s => document.querySelector(s)?.textContent ?? null, selector)
    const countNotices = () => evaluate(s => document.querySelectorAll(s).length, notice)
    const waitNotices = count => poll(async () => await countNotices() === count, mode + ' detail notice count ' + count)
    const waitFocus = selector => poll(() => evaluate(s => document.activeElement === document.querySelector(s), selector), mode + ' detail focus ' + selector)
    async function keyboardClick(selector) {
      await evaluate(s => document.querySelector(s).focus(), selector)
      await waitFocus(selector)
      await key('Enter', 13)
    }
    async function waitRequest(index, id) {
      await poll(() => evaluate(i => typeof window.__detailProbe?.requests[i]?.release === 'function', index), mode + ' detail GET ' + index)
      await poll(pending, mode + ' detail pending ' + index)
      assert.equal(await evaluate(i => window.__detailProbe.requests[i].path, index), '/api/travel-plans/' + id)
      assert.ok(await evaluate(s => document.querySelector(s).disabled
          && document.querySelector(s).getAttribute('aria-busy') === 'true'
          && !!document.querySelector(s).closest('[inert]'), refresh))
    }
    async function release(index, response, expectedStatus) {
      await evaluate((i, value) => window.__detailProbe.requests[i].release(value), index, response)
      await poll(async () => !(await pending()), mode + ' detail settled ' + index)
      assert.equal(await evaluate(i => window.__detailProbe.requests[i].status, index), expectedStatus)
    }
    async function closeNotices() {
      for (let count = await countNotices(); count > 0; count--) {
        await keyboardClick(close)
        await waitNotices(count - 1)
      }
    }
    async function openList() {
      await command('Page.navigate', { url: base + '/travel-plans' })
      await poll(() => evaluate(() => document.querySelectorAll('main ul[aria-label="旅行プラン"] li').length >= 5), mode + ' actual list')
    }
    async function openFromList(id, index = 0) {
      await keyboardClick('main a[href="/travel-plans/' + id + '"]')
      await poll(() => evaluate(() => document.querySelector('h1')?.textContent === '旅行プラン詳細'), mode + ' detail route')
      await waitRequest(index, id)
      assert.equal(await evaluate(() => document.querySelector('header nav a[aria-current="location"]')?.getAttribute('href')), '/travel-plans')
    }

    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installDetailProbe.toString() + ')()' })
    await command('Emulation.setFocusEmulationEnabled', { enabled: true })
    await command('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' })
    await command('Emulation.setLocaleOverride', { locale: 'ja-JP' })
    await viewport(1440, 900)

    await openList()
    await openFromList(firstId)
    assert.equal(await textOf(title), '')
    assert.equal(await textOf(edit), null)
    assert.equal(await evaluate(s => document.activeElement === document.querySelector(s), status), false)
    const geometry = await evaluate(s => {
      const rect = document.querySelector(s).getBoundingClientRect()
      return { top: rect.top, bottom: rect.bottom, headerBottom: document.querySelector('header').getBoundingClientRect().bottom,
        viewport: innerHeight, overflow: getComputedStyle(document.documentElement).overflow }
    }, status)
    assert.ok(Math.abs(geometry.top - geometry.headerBottom) <= 1
        && Math.abs(geometry.bottom - geometry.viewport) <= 1 && geometry.overflow === 'hidden',
        'detail loading geometry ' + JSON.stringify(geometry))
    await release(0, null, 200)
    assert.equal(await textOf(title), firstTitle)
    assert.equal(await textOf(edit), '編集する')
    assert.ok(await evaluate(s => !document.querySelector(s).hasAttribute('href'), edit))
    assert.equal(await countNotices(), 0)

    await evaluate(s => { document.querySelector(s).dataset.probeRetained = 'yes' }, edit)
    await keyboardClick(refresh)
    await waitRequest(1, firstId)
    await waitFocus(status)
    assert.equal(await textOf(title), firstTitle)
    assert.equal(await evaluate(s => document.querySelector(s).dataset.probeRetained, edit), 'yes')
    assert.equal(await evaluate(s => getComputedStyle(document.querySelector(s).firstElementChild).animationDuration, refresh), '1s')
    await key('Enter', 13)
    assert.equal(await evaluate(() => window.__detailProbe.requests.length), 2)
    await release(1, null, 200)
    await waitFocus(refresh)
    assert.equal(await textOf(title), firstTitle)
    assert.equal(await countNotices(), 0)

    await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    await keyboardClick(refresh)
    await waitRequest(2, firstId)
    await waitFocus(status)
    assert.equal(await evaluate(s => getComputedStyle(document.querySelector(s).firstElementChild).animationName, refresh), 'none')
    await release(2, { status: 503 }, 503)
    await waitNotices(1)
    await waitFocus(refresh)
    assert.equal(await textOf(title), '')
    assert.equal(await textOf(edit), null)
    assert.match(await textOf(error), /現在、旅行プランを読み込めません/)
    assert.match(await textOf(notice), /現在、旅行プランを読み込めません/)

    await keyboardClick(refresh)
    await waitRequest(3, firstId)
    await waitFocus(status)
    assert.equal(await textOf(error), null)
    await evaluate(s => document.querySelector(s).focus(), homeLink)
    await release(3, { status: 503 }, 503)
    await waitNotices(2)
    await waitFocus(homeLink)

    await keyboardClick(refresh)
    await waitRequest(4, firstId)
    await release(4, null, 200)
    await waitFocus(refresh)
    assert.equal(await textOf(error), null)
    assert.equal(await textOf(title), firstTitle)
    assert.equal(await countNotices(), 2)
    await closeNotices()

    await keyboardClick(refresh)
    await waitRequest(5, firstId)
    await release(5, { status: 200, body: { title: 'invalid' } }, 200)
    await waitNotices(1)
    assert.match(await textOf(error), /旅行プランのデータを正しく読み込めませんでした/)
    await closeNotices()

    await keyboardClick(refresh)
    await waitRequest(6, firstId)
    await keyboardClick(listLink)
    await poll(() => evaluate(() => location.pathname === '/travel-plans' && document.querySelector('h1')?.textContent === '旅行プラン一覧'), mode + ' detail exit')
    await poll(() => evaluate(() => window.__detailProbe.requests[6]?.aborted === true), mode + ' detail old request abort')
    await evaluate(() => window.__detailProbe.requests[6].release({ status: 503 }))
    await poll(() => evaluate(() => document.querySelectorAll('main ul[aria-label="旅行プラン"] li').length >= 5), mode + ' list recovered')
    assert.equal(await countNotices(), 0)
    console.log('NE_DETAIL_LIFECYCLE', mode, 'actual list/detail GET, retained content, status focus, 503 x2, invalid response, recovery, notice lifetime, header focus, route abort passed')

    const long = 'A'.repeat(96)
    const post = await fetch(base + '/api/travel-plans', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan_title: '長い内容の旅', destination_region_ids: ['okinawa', 'kyushu'],
        start_date: '2026-12-11', end_date: '2026-12-11', description: '  海\n' + long,
        highlights: [long, '海', '海'] }),
    })
    assert.equal(post.status, 201)
    const created = await post.json()
    await openList()
    await viewport(320, 720)
    await openFromList(created.id)
    await release(0, null, 200)
    assert.equal(await textOf(title), '長い内容の旅')
    assert.equal(await textOf('section[aria-labelledby="travel-plan-description-title"] p'), '  海\n' + long)
    assert.deepEqual(await evaluate(() => [...document.querySelectorAll('article li')].map(item => item.textContent)), [long, '海', '海'])
    assert.deepEqual(await evaluate(() => [...document.querySelectorAll('article dd')].map(item => item.textContent)), ['2026-12-11', '2026-12-11'])
    const layout = await evaluate(() => {
      const description = document.querySelector('section[aria-labelledby="travel-plan-description-title"] p')
      const chip = document.querySelector('article li')
      const action = document.querySelector('main button')
      const dates = document.querySelector('article dl')
      return {
        pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
        descriptionFits: description.scrollWidth <= description.clientWidth + 1,
        chipFits: chip.scrollWidth <= chip.clientWidth + 1 && chip.getBoundingClientRect().right <= innerWidth,
        preWrap: getComputedStyle(description).whiteSpace,
        actionWidth: action.getBoundingClientRect().width, actionHeight: action.getBoundingClientRect().height,
        dateColumns: getComputedStyle(dates).gridTemplateColumns.split(' ').length,
      }
    })
    assert.ok(layout.pageFits && layout.descriptionFits && layout.chipFits && layout.preWrap === 'pre-wrap'
        && layout.actionWidth === 44 && layout.actionHeight === 44 && layout.dateColumns === 1, JSON.stringify(layout))
    const statusLabel = 'article div:first-child span:last-child'
    for (const [instant, expected] of [
      ['2026-12-10T14:59:59Z', '今後'],
      ['2026-12-10T15:00:00Z', '期間中'],
      ['2026-12-11T15:00:00Z', '過去'],
    ]) {
      await evaluate(time => {
        window.__detailProbe.todayTime = Date.parse(time)
        document.dispatchEvent(new Event('visibilitychange'))
      }, instant)
      await poll(async () => await textOf(statusLabel) === expected, mode + ' JST ' + expected)
      assert.equal(await evaluate(() => window.__detailProbe.requests.length), 1)
    }
    console.log('NE_DETAIL_PRESENTATION', mode, 'actual created ID, 320px no clipped long values, ordered duplicate highlights, date columns, JST resume without GET passed', JSON.stringify(layout))

    await command('Page.navigate', { url: base + '/travel-plans/' + missingId })
    await waitRequest(0, missingId)
    await release(0, null, 404)
    await waitNotices(1)
    assert.match(await textOf(error), /対象の旅行プランが見つかりません/)
    assert.equal(await textOf(title), '')
    const rejected = await fetch(base + '/travel-plans/not-a-valid-id')
    assert.equal(rejected.status, 404)
    await command('Page.navigate', { url: base + '/travel-plans/not-a-valid-id' })
    await poll(() => evaluate(() => document.readyState === 'complete' && location.pathname === '/travel-plans/not-a-valid-id'
        && !!document.querySelector('h1')), mode + ' invalid route')
    assert.notEqual(await textOf('h1'), '旅行プラン詳細')
    assert.equal(await evaluate(() => window.__detailProbe.requests.length), 0)
    console.log('NE_DETAIL_ROUTE', mode, 'valid missing ID uses real 404 and retry UI; invalid ID rejected before Find passed')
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
    await detailBrowserProbe(base, mode)
    await browserProbe(base, mode)
    await createBrowserProbe(base, mode)
    await dateBrowserProbe(base, mode)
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
  const reactTypesPackage = require.resolve('@types/react/package.json')
  const reactTypes = readFileSync(join(dirname(reactTypesPackage), 'index.d.ts'), 'utf8')
  const formEventStart = reactTypes.indexOf('interface FormEvent<T')
  const formEventDoc = reactTypes.slice(reactTypes.lastIndexOf('/**', formEventStart), formEventStart)
  // Typecheck also validates the actual React onSubmit assignment.
  assert.ok(formEventStart >= 0 && formEventDoc.includes('@deprecated'))
  assert.ok(reactTypes.includes('interface SubmitEvent<T'))
  console.log('NE_REACT_SUBMIT_TYPES', JSON.parse(readFileSync(reactTypesPackage, 'utf8')).version,
      'SubmitEvent declared / FormEvent deprecated')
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

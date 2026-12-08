import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const require = createRequire(import.meta.url)
const nextBin = require.resolve('next/dist/bin/next')
const route = join(root, 'src/app/compiler-probe-local-only')
const dist = join(root, '.next')
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NE_DECORATOR_DIAGNOSTICS: '1' }
const targets = ['TravelPlanHttpApi.ts', 'useTravelPlanCreateUseCase.ts']

async function poll(fn, label, timeout = 45_000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await fn()
    if (value) return value
    await delay(200)
  }
  throw new Error('timeout: ' + label)
}

function evidence(log, label) {
  const lines = log.split('\n').filter(line => line.includes('NE_DECORATOR_LOADER'))
  for (const target of targets) {
    assert.ok(lines.some(line => line.includes('/' + target) && line.includes('"helper":true') && line.includes('"sourceMap":true')), label + ': no loader/map evidence for ' + target)
  }
  console.log('NE_APPLICATION_LOADER', label, [...new Set(lines)].join('\n'))
}

function inspectChunks() {
  const chunks = readdirSync(dist, { recursive: true }).filter(path => path.endsWith('.js'))
  for (const kind of ['server/', 'static/']) {
    const selected = chunks.filter(path => path.startsWith(kind)).filter(path => {
      const source = readFileSync(join(dist, path), 'utf8')
      return source.includes('The requested travel plan title is invalid.') && source.includes('Invalid travel plan creation information.')
    })
    assert.ok(selected.length > 0, 'decorated UseCase source not found: ' + kind)
    console.log('NE_APPLICATION_CHUNKS', kind, selected.length)
  }
}

async function httpSmoke(base) {
  const body = {
    plan_title: 'HTTP compiler probe', destination_region_ids: ['kansai'],
    start_date: '2027-04-01', end_date: null, highlights: [],
  }
  const response = await fetch(base + '/api/travel-plans', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  assert.equal(response.status, 201)
  const created = await response.json()
  assert.match(created.id, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  const invalid = await fetch(base + '/api/travel-plans', { method: 'POST', body: '{}' })
  assert.equal(invalid.status, 422)
  assert.ok(invalid.headers.get('x-trace-id'))
  const plans = await fetch(base + '/api/travel-plans').then(response => response.json())
  assert.ok(plans.some(plan => plan.id === created.id && plan.endDate === null))
  console.log('NE_APPLICATION_HTTP', '201/422/GET success')
}

async function browserSmoke(base) {
  const binary = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(path => path && existsSync(path))
  if (!binary) {
    console.log('NE_APPLICATION_BROWSER unavailable: no installed browser')
    return
  }
  const profile = mkdtempSync(join(tmpdir(), 'ne-compiler-browser-'))
  const chrome = spawn(binary, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--user-data-dir=' + profile, base + '/compiler-probe-local-only'], { stdio: 'ignore' })
  let socket
  try {
    const port = await poll(() => existsSync(join(profile, 'DevToolsActivePort')) && readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0], 'browser port')
    const endpoint = 'http://127.0.0.1:' + port
    const page = await poll(async () => (await fetch(endpoint + '/json/list').then(response => response.json()).catch(() => [])).find(target => target.type === 'page' && target.url.startsWith(base)), 'browser target')
    socket = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', reject, { once: true })
    })
    let id = 0
    const pending = new Map()
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data)
      const waiter = pending.get(message.id)
      if (waiter) {
        pending.delete(message.id)
        waiter(message)
      }
    })
    function evaluate(expression) {
      return new Promise((resolve, reject) => {
        const requestId = ++id
        pending.set(requestId, message => {
          if (message.error || message.result?.exceptionDetails) reject(new Error('CDP evaluation failed: ' + (message.error?.message ?? message.result?.exceptionDetails?.text ?? 'unknown')))
          else resolve(message.result?.result?.value)
        })
        socket.send(JSON.stringify({ id: requestId, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }))
      })
    }
    // 初回 navigation が完了する前は execution context が破棄され得る。
    // hydration と同一 context の button を確認してから一度だけ click する。
    let lastEvaluationError
    await poll(async () => {
      try {
        return await evaluate("document.documentElement?.dataset.decoratorProbeReady === 'true' && !!document.querySelector('#probe-run')")
      }
      catch (error) {
        lastEvaluationError = error
        return false
      }
    }, 'browser hydration').catch(error => { throw new Error(error.message, { cause: lastEvaluationError }) })
    await evaluate("document.querySelector('#probe-run').click(); true")
    const result = await poll(async () => {
      const value = await evaluate("document.querySelector('#probe-result')?.textContent")
      return value && value !== 'idle' ? value : false
    }, 'browser decorated operations')
    assert.equal(result, 'passed')
    console.log('NE_APPLICATION_BROWSER', 'hydrated click / real POST+GET / invalid title / HTTP422 / trace / async rejection identity / decoy success')
  }
  finally {
    socket?.close()
    chrome.kill()
    await delay(500)
    rmSync(profile, { recursive: true, force: true })
  }
}

async function runServer(mode, port) {
  const args = mode === 'production' ? ['start'] : ['dev']
  const server = spawn(process.execPath, [nextBin, ...args, '-H', '127.0.0.1', '-p', String(port)], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  server.stdout.on('data', data => { log += data })
  server.stderr.on('data', data => { log += data })
  try {
    const base = 'http://127.0.0.1:' + port
    await poll(async () => {
      try {
        const response = await fetch(base + '/compiler-probe-local-only', { signal: AbortSignal.timeout(20_000) })
        return response.ok
      }
      catch { return false }
    }, mode + ' route', 90_000)
    const home = await fetch(base + '/')
    assert.equal(home.status, 200)
    await httpSmoke(base)
    await browserSmoke(base)
    if (mode === 'development') evidence(log, mode)
    console.log('NE_APPLICATION_SERVER', mode, 'success')
  }
  finally {
    server.kill('SIGTERM')
    await delay(1500)
    if (server.exitCode === null) server.kill('SIGKILL')
    if (log.includes('Error:')) console.log(log.split('\n').filter(line => /Error:|NE_DECORATOR_LOADER/.test(line)).slice(-12).join('\n').replaceAll(root, '<repo>'))
  }
}

// 専用の fresh CI checkout のみ。既存 .next や利用者の route を削除しない。
assert.ok(!existsSync(route) && !existsSync(dist), 'diagnostic requires fresh checkout')
try {
  mkdirSync(route)
  writeFileSync(join(route, 'page.tsx'), "'use client'\n\nimport { useEffect, useState } from 'react'\nimport { TravelPlanRepositoryProvider } from '@/contexts/TravelPlanner/kernel/TravelPlan/providers/TravelPlanRepositoryProvider'\nimport { TravelPlanHttpApi } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi'\nimport { useTravelPlanCreateUseCase } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanCreateUseCase'\nimport { TravelPlanCreateUseCaseError } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanCreateUseCaseError'\nimport { TravelPlanRepositoryError } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError'\nimport { TravelPlanId } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/ids/TravelPlanId'\nimport { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'\nimport { HttpApiClient } from '@/support/Http/HttpApiClient'\nimport { HttpApiError } from '@/support/Http/errors/HttpApiError'\nimport { createFetchTransport } from '@/support/Http/createFetchTransport'\nimport { UiError } from '@/framework/error/UiError'\nimport { decoy } from './TravelPlanHttpApi'\n\nfunction check(condition: unknown, label: string): asserts condition {\n  if (!condition) {\n    throw new Error(label)\n  }\n}\n\nfunction Probe() {\n  const command = useTravelPlanCreateUseCase()\n  const [ready, setReady] = useState(false)\n  const [result, setResult] = useState('idle')\n\n  useEffect(() => {\n    // hydration の観測専用。製品の State contract ではない。\n    document.documentElement.dataset.decoratorProbeReady = 'true'\n    return () => { delete document.documentElement.dataset.decoratorProbeReady }\n  }, [])\n\n  async function run() {\n    setReady(true)\n    const input = {\n      title: '  Compiler probe  ',\n      destinationRegionIds: [RegionId.Kansai],\n      startDate: '2027-04-01',\n      endDate: '2027-04-03',\n      highlights: ['first', 'second'],\n    }\n    try {\n      check(decoy === 'same-name-unmodified', 'decoy')\n      const created = await command.execute(input)\n      check(TravelPlanId.isValid(created.id) && created.title === 'Compiler probe', 'result / receiver')\n      check(created.endDate === input.endDate && created.highlights.join(',') === 'first,second', 'arguments')\n      const list = await fetch('/api/travel-plans').then(response => response.json())\n      check(list.some((plan: { id: string }) => plan.id === created.id), 'POST GET')\n      try {\n        await command.execute({ ...input, title: ' ' })\n        throw new Error('invalid title not rejected')\n      }\n      catch (error) {\n        check(error instanceof TravelPlanCreateUseCaseError && error.code === 'INVALID_TITLE'\n            && error.cause instanceof RangeError, 'application translation')\n      }\n      try {\n        await command.execute({ ...input, title: 'force-server-422' })\n        throw new Error('422 not rejected')\n      }\n      catch (error) {\n        check(error instanceof TravelPlanCreateUseCaseError\n            && error.code === 'INVALID_TRAVEL_PLAN_INFORMATION'\n            && error.cause instanceof TravelPlanRepositoryError\n            && error.cause.cause instanceof HttpApiError\n            && error.cause.cause.status === 422\n            && error.traceId && error.traceId === error.cause.traceId, 'repository translation / trace')\n        check(UiError.from(error).userMessage === '旅行プランの入力内容を確認してください。', 'UI-safe message')\n      }\n      try {\n        await command.execute({ ...input, title: 'force-network-failure' })\n        throw new Error('network failure not rejected')\n      }\n      catch (error) {\n        check(error instanceof TravelPlanCreateUseCaseError\n            && error.code === 'UNEXPECTED'\n            && error.cause instanceof TravelPlanRepositoryError\n            && error.cause.cause instanceof HttpApiError\n            && error.cause.cause.cause === originalFailure, 'async rejection original identity')\n      }\n      setResult('passed')\n    }\n    catch (error) {\n      setResult(error instanceof Error ? 'failed:' + error.message : 'failed:unknown')\n    }\n  }\n  return <main><button id=\"probe-run\" disabled={ready} onClick={() => { void run() }}>Run probe</button><output id=\"probe-result\">{result}</output></main>\n}\n\nconst originalFailure = new Error('synthetic network failure')\nexport default function Page() {\n  const [repository] = useState(() => new TravelPlanHttpApi(new HttpApiClient(createFetchTransport(async (path, options) => {\n    if (options?.body === undefined || typeof options.body !== 'string') {\n      return fetch(path, options)\n    }\n    const body = JSON.parse(options.body)\n    if (body.plan_title === 'force-server-422') {\n      return fetch(path, { ...options, body: '{}' })\n    }\n    if (body.plan_title === 'force-network-failure') {\n      throw originalFailure\n    }\n    return fetch(path, options)\n  }))))\n  return <TravelPlanRepositoryProvider repository={repository}><Probe/></TravelPlanRepositoryProvider>\n}\n")
  writeFileSync(join(route, 'TravelPlanHttpApi.ts'), "export const decoy: string = 'same-name-unmodified'\n")
  const build = spawnSync(process.execPath, [nextBin, 'build'], { cwd: root, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024 })
  const log = (build.stdout ?? '') + '\n' + (build.stderr ?? '')
  console.log(log.replaceAll(root, '<repo>'))
  assert.equal(build.status, 0, 'diagnostic production build')
  evidence(log, 'production')
  inspectChunks()
  await runServer('production', 31981)
  await runServer('development', 31982)
}
finally {
  rmSync(route, { recursive: true, force: true })
  rmSync(dist, { recursive: true, force: true })
}

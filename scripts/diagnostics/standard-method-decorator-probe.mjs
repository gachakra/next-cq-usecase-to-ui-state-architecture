import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('../../', import.meta.url))
const nextBin = require.resolve('next/dist/bin/next')
const { transformSync } = require('next/dist/build/swc')
const projectPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

// 実業務 / CQ / Error に依存しない。異なる proposal の calling convention を
// runtime log で観測し、実際に method を wrap して receiver と result を検証する。
const probe = `
function decorate<This>(
    original: (this: This, value: string) => string,
    context: ClassMethodDecoratorContext<This, (this: This, value: string) => string>,
): (this: This, value: string) => string {
  console.log('NE_DECORATOR_CALL', JSON.stringify({
    firstType: typeof original,
    firstKind: Reflect.get(Object(original), 'kind') ?? null,
    secondType: typeof context,
    secondKind: context?.kind ?? null,
  }))
  return function(this: This, value: string): string {
    console.log('NE_DECORATOR_WRAPPER')
    return original.call(this, value) + ':decorated'
  }
}

class Probe {
  private readonly prefix = 'receiver'
  @decorate
  execute(value: string): string {
    return this.prefix + ':' + value
  }
}

export function runProbe(): string {
  const result = new Probe().execute('value')
  if (result !== 'receiver:value:decorated') {
    throw new Error('NE_DECORATOR_RESULT mismatch: ' + result)
  }
  console.log('NE_DECORATOR_RESULT', result)
  return result
}
`

function helperMarkers(source) {
  return [
    '__esDecorate',
    '_apply_decs_2203_r',
    '_apply_decs_2311',
    '_apply_decs_2203',
    '_decorate(',
    'An element descriptor',
    'NE_PROBE_LOADER_OUTPUT',
  ].filter(marker => source.includes(marker))
}

async function inspectTransform(label, compile) {
  try {
    const code = compile()
    console.log('NE_PROBE_EMIT', label, JSON.stringify(helperMarkers(code)))
    // 自分で作成した固定 probe の生成 JavaScript のみ実行する。
    const compiledProbe = await import('data:text/javascript;base64,' + Buffer.from(code + '\n// ' + label).toString('base64'))
    assert.equal(compiledProbe.runProbe(), 'receiver:value:decorated')
    console.log('NE_PROBE_RESULT', label, 'success')
    return { label, success: true, code }
  }
  catch (error) {
    console.log('NE_PROBE_RESULT', label, 'failure', error.message)
    return { label, success: false }
  }
}

function inspectBuildOutput(directory) {
  try {
    const files = readdirSync(join(directory, '.next'), { recursive: true })
        .filter(path => path.endsWith('.js') && /(^|[\\/])(server|static)([\\/])/.test(path))
    for (const path of files) {
      const source = readFileSync(join(directory, '.next', path), 'utf8')
      if (!source.includes('NE_DECORATOR_CALL')) {
        continue
      }
      // chunk 全体は出さず probe の呼出位置と helper の識別子だけを記録する。
      const start = source.indexOf('NE_DECORATOR_CALL')
      console.log('NE_PROBE_CHUNK', path, JSON.stringify({
        helpers: helperMarkers(source),
        excerpt: source.slice(Math.max(0, start - 70), start + 240),
      }))
    }
  }
  catch (error) {
    console.log('NE_PROBE_CHUNK_UNAVAILABLE', error.code ?? error.name)
  }
}

/**
 * 現行 lockfile の Next/React/TS を parent node_modules から解決する。
 * 元 Application の config / route / compiler / dependency は変更しない。
 * Client Component の probe も prerender を対象とし、実 browser 実行とは区別する。
 */
function buildProbe(label, { client = false, webpack = false, compiled, loaderRule } = {}) {
  const directory = mkdtempSync(join(root, '.decorator-probe-'))
  try {
    mkdirSync(join(directory, 'app'), { recursive: true })
    writeFileSync(join(directory, 'package.json'), JSON.stringify({
      name: 'standard-method-decorator-probe',
      private: true,
      dependencies: projectPackage.dependencies,
      devDependencies: projectPackage.devDependencies,
    }))
    const tsconfig = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8'))
    delete tsconfig.compilerOptions.paths
    writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify(tsconfig))
    writeFileSync(join(directory, 'app/layout.tsx'), `
import type { ReactNode } from 'react'
export default function Layout({ children }: { children: ReactNode }) {
  return <html><body>{children}</body></html>
}
`)
    const importPath = compiled ? '../probe.js' : loaderRule ? '../src/probe' : '../probe'
    if (compiled) {
      writeFileSync(join(directory, 'probe.js'), compiled)
      writeFileSync(join(directory, 'probe.d.ts'), 'export function runProbe(): string\n')
    }
    else if (loaderRule) {
      mkdirSync(join(directory, 'src'))
      writeFileSync(join(directory, 'src/probe.ts'), probe)
      // 前回試行した限定 pre-transform と同形。成功・失敗にかかわらず
      // loader の呼出と生成 marker の有無を記録する。
      writeFileSync(join(directory, 'decorator-loader.cjs'), `
const { transformSync } = require('next/dist/build/swc')
module.exports = function loader(source) {
  console.log('NE_PROBE_LOADER_APPLIED')
  const { code, map } = transformSync(source, {
    filename: this.resourcePath,
    swcrc: false,
    sourceMaps: true,
    jsc: {
      parser: { syntax: 'typescript', decorators: true },
      target: 'es2022',
      transform: { legacyDecorator: false, decoratorVersion: '2022-03' },
    },
    module: { type: 'es6' },
  })
  this.callback(null, "console.log('NE_PROBE_LOADER_OUTPUT');\\n" + code, map ? JSON.parse(map) : undefined)
}
`)
      writeFileSync(join(directory, 'next.config.mjs'), `
import { resolve } from 'node:path'
export default {
  turbopack: {
    rules: {
      '${loaderRule}': {
        loaders: [resolve(process.cwd(), 'decorator-loader.cjs')],
        as: '*.js',
      },
    },
  },
}
`)
    }
    else {
      writeFileSync(join(directory, 'probe.ts'), probe)
    }
    writeFileSync(join(directory, 'app/page.tsx'), `${client ? "'use client'\n" : ''}
import { runProbe } from '${importPath}'
export default function Page() {
  return <main>{runProbe()}</main>
}
`)
    if (compiled) {
      mkdirSync(join(directory, 'app/client'))
      writeFileSync(join(directory, 'app/client/page.tsx'), `'use client'
import { runProbe } from '../../probe.js'
export default function Page() {
  return <main>{runProbe()}</main>
}
`)
    }
    const run = spawnSync(process.execPath, [nextBin, 'build', ...(webpack ? ['--webpack'] : [])], {
      cwd: directory,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
      encoding: 'utf8',
      timeout: 100_000,
      maxBuffer: 4 * 1024 * 1024,
    })
    const log = (run.stdout ?? '') + '\n' + (run.stderr ?? '')
    console.log('NE_PROBE_BUILD', label, JSON.stringify({
      status: run.status,
      signal: run.signal,
      error: run.error?.code ?? null,
    }))
    // 失敗の種類（parse/typecheck/prerender 等）を判定できる範囲に限定する。
    console.log(log.replaceAll(directory, '<probe>').replaceAll(root, '<repository>').split('\n')
        .filter(line => /NE_DECORATOR_|NE_PROBE_LOADER_|Error|error|failed|Compiled|prerender|Module not found|Turbopack|webpack|warn/i.test(line))
        .slice(0, 35).join('\n'))
    inspectBuildOutput(directory)
    return { label, success: run.status === 0, status: run.status, error: run.error?.code ?? null }
  }
  finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

console.log('NE_PROBE_VERSIONS', JSON.stringify({
  node: process.version,
  next: require('next/package.json').version,
  typescript: ts.version,
}))
const parsed = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8'))
const options = ts.convertCompilerOptionsFromJson(parsed.compilerOptions, root).options
const tsc = await inspectTransform('tsc', () => ts.transpileModule(probe, {
  compilerOptions: { ...options, noEmit: false, incremental: false, module: ts.ModuleKind.ESNext },
  fileName: 'probe.ts',
}).outputText)
for (const version of ['default', '2022-03', '2023-11']) {
  await inspectTransform('swc-' + version, () => transformSync(probe, {
    filename: 'probe.ts',
    swcrc: false,
    jsc: {
      parser: { syntax: 'typescript', decorators: true },
      target: 'es2022',
      transform: {
        legacyDecorator: false,
        ...(version === 'default' ? {} : { decoratorVersion: version }),
      },
    },
    module: { type: 'es6' },
  }).code)
}
assert.ok(tsc.success, 'TypeScript 標準 Method Decorator の基準経路が成立しない')

const results = process.argv.includes('--loader-comparison')
    ? [
      buildProbe('turbopack-loader-project-relative', { loaderRule: 'src/probe.ts' }),
      buildProbe('turbopack-loader-basename', { loaderRule: 'probe.ts', client: true }),
      buildProbe('turbopack-precompiled-tsc-js', { compiled: tsc.code }),
    ]
    : [
      buildProbe('turbopack-server'),
      buildProbe('turbopack-client-prerender', { client: true }),
      buildProbe('webpack-server', { webpack: true }),
      buildProbe('turbopack-precompiled-tsc-js', { compiled: tsc.code }),
    ]
// 診断 script は各経路の観測結果を返す。通常の npm run build は別途必須。
// 失敗を build 成功に偽装しない。環境エラー / timeout と互換性 failure も分ける。
console.log('NE_PROBE_MATRIX', JSON.stringify(results))

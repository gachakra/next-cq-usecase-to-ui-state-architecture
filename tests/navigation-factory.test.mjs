import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'

const factoryUrl = new URL('../src/app/_composition/createNavigation.tsx', import.meta.url).href
const normalModule = 'data:text/javascript,export function Navigation() {}'
const testModule = 'data:text/javascript,export function TestNavigation() {}'

// 実際の Factory を実行し、Next の Server / Client Module 境界だけを代替する。
// Router や Browser の挙動を再現する Test ではない。
test('Navigation Factory は開発環境だけで Test Navigation を読み込み、選択する', async () => {
  const previousMode = process.env.NODE_ENV
  const testImports = []
  const resolver = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL === factoryUrl) {
        if (specifier === 'server-only') {
          return { url: 'data:text/javascript,export {}', shortCircuit: true }
        }
        if (specifier === '@/ui/layouts/Shell/Navigation') {
          return { url: normalModule, shortCircuit: true }
        }
        if (specifier === '../(test-pages)/TestNavigation') {
          testImports.push(process.env.NODE_ENV)
          return { url: testModule, shortCircuit: true }
        }
      }
      return nextResolve(specifier, context)
    },
    load(url, context, nextLoad) {
      if (url === factoryUrl) {
        const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ESNext,
            jsx: ts.JsxEmit.ReactJSX,
          },
        })
        return { format: 'module', source: outputText, shortCircuit: true }
      }
      return nextLoad(url, context)
    },
  })

  try {
    process.env.NODE_ENV = 'production'
    const { createNavigation } = await import(factoryUrl)
    const { Navigation } = await import(normalModule)

    assert.equal((await createNavigation()).type, Navigation)
    process.env.NODE_ENV = 'test'
    assert.equal((await createNavigation()).type, Navigation)
    assert.deepEqual(testImports, [])

    process.env.NODE_ENV = 'development'
    const navigation = await createNavigation()
    assert.deepEqual(testImports, ['development'])
    const { TestNavigation } = await import(testModule)
    assert.equal(navigation.type, TestNavigation)

    process.env.NODE_ENV = 'production'
    assert.equal((await createNavigation()).type, Navigation)
  }
  finally {
    resolver.deregister()
    if (previousMode === undefined) {
      delete process.env.NODE_ENV
    }
    else {
      process.env.NODE_ENV = previousMode
    }
  }
})

import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import nextConfig from '../next.config.ts'
import decoratorTargets from '../scripts/build/standard-method-decorator-targets.json' with { type: 'json' }
import standardMethodDecoratorLoader from '../scripts/build/standard-method-decorator-loader.cjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const sourceRoot = resolve(root, 'src')
const loaderPath = resolve(root, 'scripts/build/standard-method-decorator-loader.cjs')

/**
 * 暫定適応の登録漏れを、Route Graph への接続前にも検知する。
 * コメントや文字列ではなく TypeScript の Decorator node を対象にする。
 * 診断用 fixture や型負例を含む tests は Application source ではない。
 */
function decoratedSources() {
  return readdirSync(sourceRoot, { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile() && /\.(?:[cm]?ts|tsx)$/.test(entry.name))
      .map(entry => resolve(entry.parentPath, entry.name))
      .filter(file => {
        const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
        function hasDecorator(node) {
          return ts.isDecorator(node) || ts.forEachChild(node, hasDecorator) === true
        }
        return hasDecorator(source)
      })
      .map(file => file.slice(root.length).split(sep).join('/'))
      .sort()
}

function assertRegistrations(sources, targets, rules) {
  assert.deepEqual([...targets].sort(), sources, 'Decorator 使用 source と対象一覧が不一致')
  const names = targets.map(path => basename(path))
  assert.equal(new Set(names).size, names.length, '同名 target は個別の rule 設計が必要')
  assert.deepEqual(Object.keys(rules).sort(), [...names].sort(), '実効 Turbopack rule と対象一覧が不一致')

  for (const path of targets) {
    const name = basename(path)
    const rule = rules[name]
    assert.equal(rule.as, '*.js')
    assert.deepEqual(rule.loaders, [loaderPath])
    assert.ok(rule.condition.path instanceof RegExp, '対象を path condition で限定する')
    assert.ok(rule.condition.path.test(path), path)
    assert.ok(rule.condition.path.test('workspace/' + path), 'workspace prefix')
    assert.ok(!rule.condition.path.test('other/' + name), '同名の対象外 source')
    assert.ok(!rule.condition.path.test('other' + path), 'path boundary')
    assert.ok(!rule.condition.path.test(path + '.bak'), 'path suffix')
  }
}

test('Decorator 使用箇所・明示対象・実際の Next rule が一致する', () => {
  const sources = decoratedSources()
  assert.ok(sources.length > 0, '暫定適応の撤去時はこの検証も見直す')
  assertRegistrations(sources, decoratorTargets, nextConfig.turbopack.rules)
})

test('未接続の Create UseCase でも rule または明示登録を削除すると検知する', () => {
  const sources = decoratedSources()
  const rules = { ...nextConfig.turbopack.rules }
  delete rules['useTravelPlanCreateUseCase.ts']
  assert.throws(() => assertRegistrations(sources, decoratorTargets, rules), /実効 Turbopack rule/)
  const incomplete = decoratorTargets.filter(path => basename(path) !== 'useTravelPlanCreateUseCase.ts')
  assert.throws(() => assertRegistrations(sources, incomplete, rules), /Decorator 使用 source/)
})

// 変換結果が単に実行可能なだけでなく wrapper 自体が実行されることを確かめる。
// 固定の自作 fixture を対象2ファイルの resourcePath で実 Loader に渡す。
const probe = `
function decorate(original: (this: Probe, value: string) => string, context: ClassMethodDecoratorContext) {
  if (context.kind !== 'method') throw new Error('not a standard method decorator')
  return function(this: Probe, value: string) {
    return original.call(this, value) + ':decorated'
  }
}

class Probe {
  private readonly prefix = 'receiver'
  @decorate
  execute(value: string) {
    return this.prefix + ':' + value
  }
}

export const result = new Probe().execute('value')
`

test('実 Loader guard は全登録対象を許可し、標準 wrapper と source map を生成する', async () => {
  for (const path of decoratorTargets) {
    let output
    let sourceMap
    standardMethodDecoratorLoader.call({
      resourcePath: resolve(root, path),
      callback(error, code, map) {
        assert.ifError(error)
        output = code
        sourceMap = map
      },
    }, probe)
    assert.equal(typeof output, 'string')
    assert.ok(sourceMap?.mappings, '非空 source map')
    // 自作の固定 probe の変換出力のみを実行。実 Next pipeline の検証とは別。
    const compiledProbe = await import('data:text/javascript;base64,' + Buffer.from(output).toString('base64'))
    assert.equal(compiledProbe.result, 'receiver:value:decorated')
    assert.throws(() => standardMethodDecoratorLoader.call({
      resourcePath: resolve(root, 'src/other', basename(path)),
      callback() {
        assert.fail('対象外 source は変換しない')
      },
    }, probe), /unexpected module/)
  }
})

import { existsSync, readFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'

const require = createRequire(import.meta.url)
const { transformSync } = require('next/dist/build/swc')
const sourceRoot = new URL('../../src/', import.meta.url)

/**
 * Test 専用の Next SWC loader。native type stripping では実行できない parameter
 * property / 標準 decorator / TSX を含む実 Application module を変換する。
 * Next 内部 API への依存は test harness のみに閉じる。
 * server-only の解決は Server handler を Node 上で検証する場合に限る。
 */
export function registerApplicationModules({ server = false } = {}) {
  return registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith(sourceRoot.href)) {
        if (server && specifier === 'server-only'
            && (context.parentURL.startsWith(new URL('server/', sourceRoot).href)
                || context.parentURL.startsWith(new URL('app/', sourceRoot).href))) {
          return nextResolve('next/dist/compiled/server-only/empty.js', context)
        }
        const base = specifier.startsWith('@/')
            ? new URL(specifier.slice(2), sourceRoot)
            : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : undefined
        if (base) {
          const target = ['.ts', '.tsx']
              .map(extension => new URL(base.href + extension))
              .find(candidate => existsSync(candidate))
          if (target) {
            return nextResolve(target.href, context)
          }
        }
      }
      return nextResolve(specifier, context)
    },
    load(url, context, nextLoad) {
      // Fake の JSON import attribute は Node の native loader で維持する。
      if (url.startsWith(sourceRoot.href) && /\.tsx?$/.test(url)
          && !url.endsWith('/TravelPlanFakeDataSource.ts')) {
        const { code } = transformSync(readFileSync(new URL(url), 'utf8'), {
          filename: new URL(url).pathname,
          swcrc: false,
          jsc: {
            parser: { syntax: 'typescript', tsx: url.endsWith('.tsx'), decorators: true },
            target: 'es2022',
            transform: { legacyDecorator: false, decoratorVersion: '2022-03', react: { runtime: 'automatic' } },
          },
          module: { type: 'es6' },
        })
        return { format: 'module', source: code, shortCircuit: true }
      }
      return nextLoad(url, context)
    },
  })
}

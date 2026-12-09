import { basename, resolve } from 'node:path'
import type { NextConfig } from 'next'
import decoratorTargets from './scripts/build/standard-method-decorator-targets.json' with { type: 'json' }

// 暫定 Compiler adaptation: Next 16.4.6 の標準 Method Decorator 互換性を補う。
// basename rule と path condition を併用し、登録された source だけを変換する。
// Next の通常変換が同じ意味契約を満たせば撤去する。Application には依存させない。
const standardMethodDecoratorLoader = resolve('scripts/build/standard-method-decorator-loader.cjs')

const nextConfig: NextConfig = {
  // Proxy で同一オリジンへ書き換えるため、リクエスト URL の正規化を省く。
  skipProxyUrlNormalize: true,
  turbopack: {
    rules: Object.fromEntries(decoratorTargets.map(path => [
      basename(path),
      {
        condition: { path: new RegExp('(?:^|/)' + path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') },
        loaders: [standardMethodDecoratorLoader],
        as: '*.js',
      },
    ])),
  },
}

export default nextConfig

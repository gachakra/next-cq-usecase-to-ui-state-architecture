// 暫定 Compiler adaptation: Next 付属 SWC の明示 2022-03 変換を適用する。
// Application の Error 意味契約・型契約・既定 bundler は変更しない。
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS build loader。
const { transformSync } = require('next/dist/build/swc')

// eslint-disable-next-line @typescript-eslint/no-require-imports -- config と同一の明示登録を参照する。
const targetPaths = require('./standard-method-decorator-targets.json')

module.exports = function standardMethodDecoratorLoader(source) {
  const resourcePath = this.resourcePath.replaceAll('\\', '/')
  const target = targetPaths.find(path => resourcePath.endsWith('/' + path))
  if (!target) {
    throw new Error('Standard method decorator loader matched an unexpected module.')
  }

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
  this.callback(null, code, map ? JSON.parse(map) : undefined)
}

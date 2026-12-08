// Next 付属の SWC に変換版を明示する。限定した decorated module にのみ適用。
// 暫定の Toolchain adaptation であり Application runtime の依存ではない。
// Next/SWC 更新時は通常の build pipeline へ戻せるか再評価する。
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Node の build loader は CommonJS entry を使用。
const { transformSync } = require('next/dist/build/swc')

module.exports = function standardMethodDecoratorLoader(source) {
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

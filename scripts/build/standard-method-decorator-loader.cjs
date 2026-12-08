// 実験: Next 付属 SWC の明示 2022-03 変換を適用する。
// Application の Error 意味契約・型契約・既定 bundler は変更しない。
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS build loader。
const { transformSync } = require('next/dist/build/swc')

const targetPaths = [
  'src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts',
  'src/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanCreateUseCase.ts',
]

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
  // 調査時だけ出力する build evidence。生成 JS に marker を混ぜず source map を保つ。
  if (process.env.NE_DECORATOR_DIAGNOSTICS === '1') {
    console.log('NE_DECORATOR_LOADER', target, JSON.stringify({
      helper: code.includes('_apply_decs_2203_r'),
      sourceMap: Boolean(map && JSON.parse(map).mappings),
    }))
  }
  this.callback(null, code, map ? JSON.parse(map) : undefined)
}

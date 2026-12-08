import { resolve } from 'node:path'
import type { NextConfig } from 'next'

// Next 16.4.6 の既定 Decorator transform と TC39 Method Decorator の互換性を
// 確保するための限定的な build adaptation。Application の型契約は変更しない。
const standardDecoratorRule = {
  loaders: [resolve(process.cwd(), 'scripts/build/standard-method-decorator-loader.cjs')],
  as: '*.js',
}

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      'src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/repositories/TravelPlanHttpApi.ts': standardDecoratorRule,
      'src/contexts/TravelPlanner/kernel/TravelPlan/usecases/useTravelPlanCreateUseCase.ts': standardDecoratorRule,
    },
  },
  // Proxy で同一オリジンへ書き換えるため、リクエスト URL の正規化を省く。
  skipProxyUrlNormalize: true,
}

export default nextConfig

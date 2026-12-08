import { resolve } from 'node:path'
import type { NextConfig } from 'next'

// 実験: Next 16.4.6 の旧 Decorator transform を対象2 module だけで回避する。
// basename rule と path condition の両方を満たす場合に限定する。
const standardMethodDecoratorLoader = resolve('scripts/build/standard-method-decorator-loader.cjs')

const nextConfig: NextConfig = {
  // Proxy で同一オリジンへ書き換えるため、リクエスト URL の正規化を省く。
  skipProxyUrlNormalize: true,
  turbopack: {
    rules: {
      'TravelPlanHttpApi.ts': {
        condition: { path: /(?:^|\/)src\/contexts\/TravelPlanner\/kernel\/TravelPlan\/infrastructure\/repositories\/TravelPlanHttpApi\.ts$/ },
        loaders: [standardMethodDecoratorLoader],
        as: '*.js',
      },
      'useTravelPlanCreateUseCase.ts': {
        condition: { path: /(?:^|\/)src\/contexts\/TravelPlanner\/kernel\/TravelPlan\/usecases\/useTravelPlanCreateUseCase\.ts$/ },
        loaders: [standardMethodDecoratorLoader],
        as: '*.js',
      },
    },
  },
}

export default nextConfig

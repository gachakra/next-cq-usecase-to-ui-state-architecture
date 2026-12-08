import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Proxy で同一オリジンへ書き換えるため、リクエスト URL の正規化を省く。
  skipProxyUrlNormalize: true,
}

export default nextConfig

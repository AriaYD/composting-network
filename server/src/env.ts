import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
// .env 放在仓库根目录
dotenv.config({ path: path.join(root, '.env') })

export type Env = ReturnType<typeof loadEnv>

export function loadEnv(src: Record<string, string | undefined> = process.env) {
  const port = Number(src.PORT ?? 8787)
  const mock = src.MOCK_PROVIDERS === '1'
  const publicBaseUrl = (src.PUBLIC_BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '')
  const self = `http://127.0.0.1:${port}`
  const trim = (v: string | undefined, fallback: string) => (v || fallback).replace(/\/$/, '')
  // 模拟按服务区分：填了真实凭据的服务走真实环境，没填的才用模拟
  const mockSemi = mock && !src.SEMI_CLIENT_ID
  const mockRice = mock && !src.RICE_CLIENT_ID && !src.RICE_PAYMENT_KEY
  return {
    root,
    port,
    production: src.NODE_ENV === 'production',
    publicBaseUrl,
    dataDir: src.DATA_DIR ? path.resolve(src.DATA_DIR) : path.join(root, 'data'),
    webDist: path.join(root, 'web', 'dist'),
    mockProviders: mockSemi || mockRice,
    demoMode: src.DEMO_MODE === '1',
    adminSemiSubs: (src.ADMIN_SEMI_SUBS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    mapTileUrl: src.MAP_TILE_URL ?? '',
    semi: {
      mock: mockSemi,
      // 浏览器同意页所在站点，与 API 站点不同（Semi 的 discovery 不能用于浏览器跳转）
      frontendUrl: trim(src.SEMI_FRONTEND_URL, mockSemi ? `${publicBaseUrl}/mock/semi` : 'https://www.semi.im'),
      issuer: trim(src.SEMI_ISSUER, mockSemi ? `${self}/mock/semi` : 'https://api.semi.im'),
      clientId: src.SEMI_CLIENT_ID || (mockSemi ? 'mock-semi-client' : ''),
      clientSecret: src.SEMI_CLIENT_SECRET || (mockSemi ? 'mock-semi-secret' : ''),
      redirectUri: src.SEMI_REDIRECT_URI || `${publicBaseUrl}/auth/semi/callback`,
    },
    rice: {
      mock: mockRice,
      url: trim(src.RICE_URL, mockRice ? `${publicBaseUrl}/mock/rice` : 'https://xjdao.net'),
      apiUrl: trim(src.RICE_API_URL, mockRice ? `${self}/mock/rice` : 'https://xjdao.net'),
      clientId: src.RICE_CLIENT_ID || (mockRice ? 'mock-rice-client' : ''),
      clientSecret: src.RICE_CLIENT_SECRET || (mockRice ? 'mock-rice-secret' : ''),
      redirectUri: src.RICE_REDIRECT_URI || `${publicBaseUrl}/auth/rice/callback`,
      paymentKey: src.RICE_PAYMENT_KEY || (mockRice ? 'mock-rice-payment-key' : ''),
      pointId: src.RICE_POINT_ID || (mockRice ? 'mockricepoint' : ''),
      checkoutOrigin: trim(src.RICE_CHECKOUT_ORIGIN, mockRice ? publicBaseUrl : 'https://xjdao.net'),
      // 肥力兑换稻米用的应用钱包（Faucet）：每个稻米账号只能领一次，数量在登记时固定
      faucetAppId: src.RICE_FAUCET_APP_ID || (mockRice ? 'mock-faucet' : ''),
      faucetKey: src.RICE_FAUCET_KEY || (mockRice ? 'mock-faucet-key' : ''),
      faucetAmount: Math.max(1, Math.floor(Number(src.RICE_FAUCET_AMOUNT) || 1)),
    },
  }
}

import type { Deps } from '../context.js'

// 稻米（xjdao）接口客户端。接口形状见 https://github.com/xjdao2025/integration

export type PaymentIntent = {
  id: string
  external_order_id: string
  status: 'pending' | 'succeeded' | 'expired' | 'canceled'
  point_id: string
  amount: string
  expires_at?: string
  checkout_url?: string
  transaction_id?: string
}

export class RiceError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(`rice ${status} ${code}`)
  }
}

async function call(deps: Deps, path: string, init: RequestInit & { bearer: string }) {
  const { bearer, headers, ...rest } = init
  let res: Response
  try {
    res = await deps.fetch(`${deps.env.rice.apiUrl}${path}`, {
      ...rest,
      headers: { Authorization: `Bearer ${bearer}`, ...headers },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new RiceError(0, 'network')
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok) {
    const code = typeof data?.error === 'string' ? data.error : 'http_error'
    console.warn('[rice]', rest.method ?? 'GET', path.split('/').slice(0, 3).join('/'), res.status, code)
    throw new RiceError(res.status, code)
  }
  return data
}

function asIntent(data: Record<string, unknown> | null): PaymentIntent {
  const d = data?.data as PaymentIntent | undefined
  if (!d || typeof d.id !== 'string' || typeof d.status !== 'string') throw new RiceError(502, 'bad_response')
  return d
}

/** 创建支付订单。同一个 external_order_id 重复调用返回同一笔订单 */
export async function createPaymentIntent(deps: Deps, externalOrderId: string, amount: number) {
  const data = await call(deps, '/v1/payment-intents', {
    method: 'POST',
    bearer: deps.env.rice.paymentKey,
    headers: { 'Content-Type': 'application/json' },
    // amount 必须是规范的正整数字符串
    body: JSON.stringify({ external_order_id: externalOrderId, amount: String(amount) }),
  })
  return asIntent(data)
}

export async function getPaymentIntent(deps: Deps, id: string) {
  return asIntent(await call(deps, `/v1/payment-intents/${encodeURIComponent(id)}`, { bearer: deps.env.rice.paymentKey }))
}

/** 收银台地址必须在约定的站点和路径下才允许跳转 */
export function validCheckoutUrl(deps: Deps, url: string | undefined) {
  try {
    const u = new URL(url ?? '')
    return u.origin === deps.env.rice.checkoutOrigin && u.pathname.includes('/point-checkout/')
  } catch {
    return false
  }
}

export type PostInput = { text: string; article: { url: string; title: string; description: string } }

/** 以授权用户的身份发帖。超时或 429/503 时用同一个幂等键重试 */
export async function publishPost(deps: Deps, userToken: string, idempotencyKey: string, input: PostInput) {
  let last: RiceError | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const data = await call(deps, '/v1/posts', {
        method: 'POST',
        bearer: userToken,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(input),
      })
      const postUrl = typeof data?.post_url === 'string' ? data.post_url : ''
      if (!postUrl) throw new RiceError(502, 'bad_response')
      return { postUrl, uri: String(data?.uri ?? ''), cid: String(data?.cid ?? '') }
    } catch (e) {
      if (!(e instanceof RiceError)) throw e
      last = e
      if (![0, 429, 503].includes(e.status)) break
      await new Promise((r) => setTimeout(r, deps.env.rice.mock ? 10 : 800 * (attempt + 1)))
    }
  }
  throw last!
}

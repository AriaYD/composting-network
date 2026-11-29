import { and, eq, lt } from 'drizzle-orm'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Ctx, Deps } from '../context.js'
import { oauthStates } from '../db/schema.js'
import { randomToken, sha256url } from '../lib/util.js'

const TTL = 10 * 60 * 1000

/** 只允许站内相对路径，防止开放重定向 */
export function safeNext(next: string | undefined) {
  return next && /^\/(?![/\\])/.test(next) ? next : '/'
}

/** rice 是管理员的发帖授权，rice_bind 是普通用户绑定稻米账号 */
type Provider = 'semi' | 'rice' | 'rice_bind'

/** 发起一次授权：state 与 PKCE verifier 落库（一次性、10 分钟），并用 cookie 绑定当前浏览器 */
export function beginOAuth(c: Ctx, deps: Deps, provider: Provider, next: string, userId?: string) {
  const state = randomToken()
  const verifier = randomToken()
  const now = deps.now()
  deps.db.delete(oauthStates).where(lt(oauthStates.expiresAt, now)).run()
  deps.db.insert(oauthStates).values({ state, provider, verifier, next, userId: userId ?? null, expiresAt: now + TTL }).run()
  setCookie(c, `oauth_${provider}`, state, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: deps.env.publicBaseUrl.startsWith('https://'),
    path: '/auth',
    maxAge: TTL / 1000,
  })
  return { state, challenge: sha256url(verifier) }
}

/** 校验回调里的 state：必须属于这个浏览器、未过期、未用过；通过后立即作废 */
export function consumeOAuth(c: Ctx, deps: Deps, provider: Provider, state: string | undefined) {
  const cookie = getCookie(c, `oauth_${provider}`)
  deleteCookie(c, `oauth_${provider}`, { path: '/auth' })
  if (!state || !cookie || cookie !== state) return null
  const res = deps.db
    .update(oauthStates)
    .set({ used: true })
    .where(and(eq(oauthStates.state, state), eq(oauthStates.provider, provider), eq(oauthStates.used, false)))
    .run()
  if (res.changes !== 1) return null
  const row = deps.db.select().from(oauthStates).where(eq(oauthStates.state, state)).get()
  if (!row || row.expiresAt <= deps.now()) return null
  return row
}

/** 回调参数不允许重复出现 */
export function singleParams(c: Ctx, names: string[]) {
  const all = c.req.queries()
  return names.every((n) => (all[n]?.length ?? 0) <= 1)
}

export async function postForm(deps: Deps, url: string, form: Record<string, string>) {
  const res = await deps.fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  return { ok: res.ok, status: res.status, data }
}

export async function getJson(deps: Deps, url: string, bearer: string) {
  const res = await deps.fetch(url, {
    headers: { Authorization: `Bearer ${bearer}` },
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  return { ok: res.ok, status: res.status, data }
}

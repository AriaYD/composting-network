import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { createSession, destroySession } from '../auth/session.js'
import { type AppEnv, type Deps, requireUser } from '../context.js'
import { users } from '../db/schema.js'
import { beginOAuth, consumeOAuth, getJson, postForm, safeNext, singleParams } from '../integrations/oauth.js'
import { newId } from '../lib/util.js'

export function authRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { env, db } = deps

  app.get('/auth/semi/start', (c) => {
    const { state, challenge } = beginOAuth(c, deps, 'semi', safeNext(c.req.query('next')))
    const q = new URLSearchParams({
      client_id: env.semi.clientId,
      redirect_uri: env.semi.redirectUri,
      response_type: 'code',
      scope: 'openid profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })
    return c.redirect(`${env.semi.frontendUrl}/oauth/authorize?${q}`, 303)
  })

  app.get('/auth/semi/callback', async (c) => {
    const fail = (reason: string) => c.redirect(`/login?error=${reason}`, 302)
    if (!singleParams(c, ['code', 'state', 'error'])) return fail('state')
    // 无论成功还是被拒绝，都先核对并作废 state
    const attempt = consumeOAuth(c, deps, 'semi', c.req.query('state'))
    if (!attempt) return fail('state')
    if (c.req.query('error')) return fail('denied')
    const code = c.req.query('code')
    if (!code) return fail('state')

    let token: Awaited<ReturnType<typeof postForm>>
    try {
      token = await postForm(deps, `${env.semi.issuer}/oauth/token`, {
        grant_type: 'authorization_code',
        client_id: env.semi.clientId,
        client_secret: env.semi.clientSecret,
        code,
        redirect_uri: env.semi.redirectUri,
        code_verifier: attempt.verifier,
      })
    } catch {
      return fail('exchange')
    }
    const accessToken = token.data?.access_token
    if (!token.ok || token.data?.token_type !== 'Bearer' || typeof accessToken !== 'string' || !accessToken) {
      console.warn('[semi] 换码失败', token.status)
      return fail('exchange')
    }

    let info: Awaited<ReturnType<typeof getJson>>
    try {
      info = await getJson(deps, `${env.semi.issuer}/oauth/userinfo`, accessToken)
    } catch {
      return fail('userinfo')
    }
    const rawSub = info.data?.sub
    const sub = typeof rawSub === 'string' ? rawSub.trim() : Number.isSafeInteger(rawSub) ? String(rawSub) : ''
    if (!info.ok || !sub) {
      console.warn('[semi] 读取用户信息失败', info.status)
      return fail('userinfo')
    }
    const handle = typeof info.data?.handle === 'string' ? info.data.handle.trim().slice(0, 40) : ''
    const phoneRaw = typeof info.data?.phone === 'string' ? info.data.phone.replace(/[\s-]/g, '').replace(/^\+?86/, '') : ''
    const phone = info.data?.phone_verified === true && /^\d{11}$/.test(phoneRaw) ? phoneRaw : null

    const issuer = env.semi.issuer
    let user = db
      .select()
      .from(users)
      .where(and(eq(users.semiIssuer, issuer), eq(users.semiSub, sub)))
      .get()
    if (!user && env.semi.mock) {
      // 模拟登录：把示例用户绑定到对应的模拟 Semi 账号
      const seeded = db.select().from(users).where(eq(users.id, sub)).get()
      if (seeded && !seeded.semiSub) {
        db.update(users).set({ semiIssuer: issuer, semiSub: sub }).where(eq(users.id, sub)).run()
        user = { ...seeded, semiIssuer: issuer, semiSub: sub }
      }
    }
    if (!user) {
      // 首次登录即注册
      const id = newId('u_')
      db.insert(users)
        .values({
          id,
          semiIssuer: issuer,
          semiSub: sub,
          handle,
          nickname: handle || `邻居${sub.slice(-4)}`,
          phone,
          role: env.adminSemiSubs.includes(sub) ? 'admin' : 'member',
          createdAt: deps.now(),
        })
        .run()
      user = db.select().from(users).where(eq(users.id, id)).get()!
    } else {
      const patch: Partial<typeof users.$inferInsert> = {}
      if (handle && handle !== user.handle) patch.handle = handle
      if (phone && !user.phone) patch.phone = phone
      if (env.adminSemiSubs.includes(sub) && user.role !== 'admin') patch.role = 'admin'
      if (Object.keys(patch).length) db.update(users).set(patch).where(eq(users.id, user.id)).run()
    }
    createSession(c, deps, user.id)
    return c.redirect(attempt.next, 302)
  })

  app.post('/api/auth/logout', (c) => {
    requireUser(c)
    destroySession(c, deps)
    return c.json({ ok: true })
  })

  return app
}

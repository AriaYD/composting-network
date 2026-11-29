import { and, desc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Ctx, type Deps, parseBody, requireRole, requireUser } from '../context.js'
import { feedActivities, newsPosts, riceExchangeOrders, ricePublications, sessions, tasks, users } from '../db/schema.js'
import { beginOAuth, consumeOAuth, getJson, postForm, safeNext, singleParams } from '../integrations/oauth.js'
import { RiceError, createPaymentIntent, publishPost, validCheckoutUrl } from '../integrations/rice.js'
import { HttpError, bad, bjDate, bjShort, conflict, newId, notFound } from '../lib/util.js'
import { settleOrder } from '../services/exchange.js'
import { riceRate } from './me.js'

const SCOPE = 'identity profile posts:write'

export function riceRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db, env } = deps
  const exchangeEnabled = () => !!env.rice.paymentKey && !!env.rice.pointId
  const publishEnabled = () => !!env.rice.clientId && !!env.rice.clientSecret

  const orderView = (o: typeof riceExchangeOrders.$inferSelect) => ({ id: o.id, riceAmount: o.riceAmount, fertility: o.fertility, status: o.status, time: bjShort(o.createdAt) })

  // ── 稻米兑换肥力 ──
  app.get('/api/exchange', (c) => {
    const user = requireUser(c)
    const orders = db.select().from(riceExchangeOrders).where(eq(riceExchangeOrders.userId, user.id)).orderBy(desc(riceExchangeOrders.createdAt)).limit(20).all()
    return c.json({ enabled: exchangeEnabled(), rate: riceRate(deps), orders: orders.map(orderView) })
  })

  app.post('/api/exchange/orders', async (c) => {
    const user = requireUser(c)
    if (!exchangeEnabled()) throw bad('稻米兑换还没有开通')
    const { riceAmount } = await parseBody(c, z.object({ riceAmount: z.number().int('稻米数量要是整数').min(1, '至少兑换 1 稻米').max(10000, '一次最多兑换 10000 稻米') }))
    const rate = riceRate(deps)
    const id = newId('ex_')
    const now = deps.now()
    // 先落本地订单，订单号同时作为稻米的 external_order_id（幂等键）
    db.insert(riceExchangeOrders).values({ id, userId: user.id, riceAmount, rate, fertility: riceAmount * rate, createdAt: now }).run()
    try {
      const intent = await createPaymentIntent(deps, id, riceAmount)
      if (intent.external_order_id !== id || intent.amount !== String(riceAmount) || intent.point_id !== env.rice.pointId || !validCheckoutUrl(deps, intent.checkout_url)) {
        throw new RiceError(502, 'bad_response')
      }
      const expiresAt = intent.expires_at ? Date.parse(intent.expires_at) : now + 30 * 60_000
      db.update(riceExchangeOrders).set({ riceIntentId: intent.id, expiresAt: Number.isFinite(expiresAt) ? expiresAt : now + 30 * 60_000 }).where(eq(riceExchangeOrders.id, id)).run()
      return c.json({ id, checkoutUrl: intent.checkout_url, fertility: riceAmount * rate })
    } catch (e) {
      db.update(riceExchangeOrders).set({ status: 'canceled' }).where(eq(riceExchangeOrders.id, id)).run()
      if (e instanceof RiceError) throw new HttpError(502, 'upstream_error', '稻米支付暂时不可用，请稍后再试')
      throw e
    }
  })

  // 稻米收银台「返回应用」的落地地址
  app.get('/exchange/return', async (c) => {
    const intentId = c.req.query('rice_order_id')
    const order = intentId ? db.select().from(riceExchangeOrders).where(eq(riceExchangeOrders.riceIntentId, intentId)).get() : undefined
    if (!order) return c.redirect('/mine?exchange=failed', 302)
    let status: string = order.status
    try {
      status = await settleOrder(deps, order)
    } catch {
      status = 'pending'
    }
    return c.redirect(`/mine?exchange=${status === 'succeeded' ? 'ok' : status === 'pending' ? 'pending' : 'failed'}`, 302)
  })

  app.post('/api/exchange/orders/:id/refresh', async (c) => {
    const user = requireUser(c)
    const order = db
      .select()
      .from(riceExchangeOrders)
      .where(and(eq(riceExchangeOrders.id, c.req.param('id')), eq(riceExchangeOrders.userId, user.id)))
      .get()
    if (!order) throw notFound('没有这笔兑换')
    try {
      await settleOrder(deps, order)
    } catch (e) {
      if (e instanceof RiceError) throw new HttpError(502, 'upstream_error', '稻米支付暂时不可用，请稍后再试')
      throw e
    }
    return c.json(orderView(db.select().from(riceExchangeOrders).where(eq(riceExchangeOrders.id, order.id)).get()!))
  })

  // ── 稻米授权（管理员发帖用）──
  app.get('/auth/rice/start', (c) => {
    const user = requireRole(c, 'admin')
    if (!publishEnabled()) throw bad('稻米社区发布还没有开通')
    const { state, challenge } = beginOAuth(c, deps, 'rice', safeNext(c.req.query('next')), user.id)
    const q = new URLSearchParams({
      client_id: env.rice.clientId,
      redirect_uri: env.rice.redirectUri,
      response_type: 'code',
      scope: SCOPE,
      state,
      code_challenge_method: 'S256',
      code_challenge: challenge,
    })
    return c.redirect(`${env.rice.url}/oauth/authorize?${q}`, 303)
  })

  app.get('/auth/rice/callback', async (c) => {
    const back = (next: string, result: string) => c.redirect(`${next}${next.includes('?') ? '&' : '?'}rice=${result}`, 302)
    if (!singleParams(c, ['code', 'state', 'error'])) return back('/workbench/admin', 'failed')
    const attempt = consumeOAuth(c, deps, 'rice', c.req.query('state'))
    const user = c.get('user')
    const sid = c.get('sid')
    // 授权必须回到发起它的那个管理员会话
    if (!attempt || !user || !sid || attempt.userId !== user.id || user.role !== 'admin') return back('/workbench/admin', 'failed')
    const code = c.req.query('code')
    if (c.req.query('error') || !code) return back(attempt.next, 'denied')

    try {
      const token = await postForm(deps, `${env.rice.apiUrl}/api/oauth/token`, {
        grant_type: 'authorization_code',
        client_id: env.rice.clientId,
        client_secret: env.rice.clientSecret,
        code,
        redirect_uri: env.rice.redirectUri,
        code_verifier: attempt.verifier,
      })
      const accessToken = token.data?.access_token
      const scope = typeof token.data?.scope === 'string' ? token.data.scope.split(/\s+/) : []
      if (!token.ok || token.data?.token_type !== 'Bearer' || typeof accessToken !== 'string' || !accessToken) return back(attempt.next, 'failed')
      // 用户可能没有同意发帖权限
      if (!scope.includes('posts:write')) return back(attempt.next, 'noscope')
      const info = await getJson(deps, `${env.rice.apiUrl}/api/oauth/userinfo`, accessToken)
      const sub = typeof info.data?.sub === 'string' ? info.data.sub : ''
      if (!info.ok || !sub) return back(attempt.next, 'failed')
      const expiresIn = Number(token.data?.expires_in) > 0 ? Number(token.data?.expires_in) : 900
      // 令牌只放在当前会话里，留 30 秒余量
      db.update(sessions).set({ riceToken: accessToken, riceTokenExpiresAt: deps.now() + (expiresIn - 30) * 1000 }).where(eq(sessions.id, sid)).run()
      db.update(users).set({ riceUserId: sub, riceHandle: typeof info.data?.handle === 'string' ? info.data.handle : '' }).where(eq(users.id, user.id)).run()
      return back(attempt.next, 'ok')
    } catch {
      return back(attempt.next, 'failed')
    }
  })

  const riceToken = (c: Ctx) => {
    const sid = c.get('sid')
    const s = sid ? db.select().from(sessions).where(eq(sessions.id, sid)).get() : undefined
    return s?.riceToken && (s.riceTokenExpiresAt ?? 0) > deps.now() ? s.riceToken : null
  }

  // ── 发布到稻米社区 ──
  type Target = { type: 'activity' | 'task' | 'news'; id: string; title: string; sub: string; description: string; path: string }

  const candidates = (): Target[] => {
    const today = bjDate(deps.now())
    const acts = db.select().from(feedActivities).orderBy(desc(feedActivities.date)).all()
    const tks = db.select().from(tasks).where(eq(tasks.status, 'approved')).orderBy(desc(tasks.createdAt)).all()
    const news = db.select().from(newsPosts).orderBy(desc(newsPosts.createdAt)).all()
    return [
      ...acts
        .filter((a) => a.date >= today)
        .reverse()
        .map((a): Target => ({ type: 'activity', id: a.id, title: a.title, sub: [a.date.slice(5), a.place].filter(Boolean).join(' · '), description: a.description, path: `/activities/${a.id}` })),
      ...tks.map((t): Target => ({ type: 'task', id: t.id, title: t.title, sub: [t.rewardText, t.timeText].filter(Boolean).join(' · '), description: t.description, path: `/tasks/${t.id}` })),
      ...news.map((n): Target => ({ type: 'news', id: n.id, title: n.title, sub: [n.tag, bjDate(n.createdAt)].filter(Boolean).join(' · '), description: n.summary, path: `/feed/news/${n.id}` })),
    ]
  }

  app.get('/api/admin/rice', (c) => {
    const user = requireRole(c, 'admin')
    const pubs = db.select().from(ricePublications).where(eq(ricePublications.status, 'published')).all()
    return c.json({
      enabled: publishEnabled(),
      authorized: !!riceToken(c),
      handle: user.riceHandle ?? '',
      candidates: candidates().map((t) => ({
        type: t.type,
        id: t.id,
        title: t.title,
        sub: t.sub,
        postUrl: pubs.find((p) => p.targetType === t.type && p.targetId === t.id)?.postUrl ?? null,
      })),
    })
  })

  app.post('/api/admin/rice/publish', async (c) => {
    const user = requireRole(c, 'admin')
    if (!publishEnabled()) throw bad('稻米社区发布还没有开通')
    const body = await parseBody(c, z.object({ type: z.enum(['activity', 'task', 'news']), id: z.string(), text: z.string().trim().max(300, '正文最多 300 字').default('') }))
    const target = candidates().find((t) => t.type === body.type && t.id === body.id)
    if (!target) throw notFound('没有这条可发布的内容')

    const where = and(eq(ricePublications.targetType, body.type), eq(ricePublications.targetId, body.id))
    const existing = db.select().from(ricePublications).where(where).get()
    if (existing?.status === 'published') throw conflict('already_published', '这条内容已经发布到稻米社区了')

    const token = riceToken(c)
    if (!token) throw new HttpError(401, 'rice_auth_required', '请先用稻米账号授权')
    const riceUserId = db.select().from(users).where(eq(users.id, user.id)).get()?.riceUserId ?? ''

    // 幂等键在发送前落库：同一个人用同样的正文重试时沿用原键，换了正文或账号才用新键
    const reuse = existing && existing.text === body.text && existing.riceUserId === riceUserId
    const key = reuse ? existing.idempotencyKey : `${body.type}-${body.id}-${newId()}`
    const now = deps.now()
    if (!existing) {
      db.insert(ricePublications).values({ id: newId('rp_'), targetType: body.type, targetId: body.id, text: body.text, idempotencyKey: key, riceUserId, publishedBy: user.id, createdAt: now }).run()
    } else if (!reuse) {
      db.update(ricePublications).set({ text: body.text, idempotencyKey: key, riceUserId, publishedBy: user.id }).where(where).run()
    }

    try {
      const post = await publishPost(deps, token, key, {
        text: body.text,
        article: { url: `${env.publicBaseUrl}${target.path}`, title: target.title, description: target.description.slice(0, 300) },
      })
      db.update(ricePublications).set({ status: 'published', postUrl: post.postUrl, uri: post.uri, cid: post.cid, createdAt: now }).where(where).run()
      return c.json({ postUrl: post.postUrl })
    } catch (e) {
      if (!(e instanceof RiceError)) throw e
      if (e.status === 401) {
        const sid = c.get('sid')
        if (sid) db.update(sessions).set({ riceToken: null, riceTokenExpiresAt: null }).where(eq(sessions.id, sid)).run()
        throw new HttpError(401, 'rice_auth_required', '稻米授权已过期，请重新授权')
      }
      if (e.status === 403) throw new HttpError(403, 'rice_scope_missing', '稻米账号没有授予发帖权限')
      if (e.code === 'content_blocked') throw bad('内容没有通过稻米社区的检查', 'content_blocked')
      if (e.status === 400 || e.status === 422) throw bad('稻米社区没有接受这条内容，请检查正文长度')
      throw new HttpError(502, 'upstream_error', '稻米社区暂时不可用，请稍后再试')
    }
  })

  return app
}

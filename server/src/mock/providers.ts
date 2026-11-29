import { ne } from 'drizzle-orm'
import { Hono } from 'hono'
import { html } from 'hono/html'
import type { Deps } from '../context.js'
import { users } from '../db/schema.js'
import { newId, randomToken, sha256url } from '../lib/util.js'

/**
 * 模拟 Semi 与稻米（xjdao）服务，接口形状与官方接入文档一致。
 * 只在 MOCK_PROVIDERS=1 时挂载，用于本机运行和自动化测试，不用于正式环境。
 */

type Code = { sub: string; handle: string; phone: string; scope: string; clientId: string; redirectUri: string; challenge: string; exp: number }
type Token = { sub: string; handle: string; phone: string; scope: string }
type Intent = {
  id: string
  external_order_id: string
  status: 'pending' | 'succeeded' | 'expired' | 'canceled'
  point_id: string
  amount: string
  expires_at: string
  transaction_id?: string
  checkoutToken: string
}
type Post = { id: string; key: string; body: string; author: string; text: string; article: { url?: string; title?: string; description?: string } | null }

const page = (title: string, body: unknown) => html`<!doctype html>
  <html lang="zh-CN">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${title}</title>
      <style>
        * { box-sizing: border-box }
        body { margin: 0; background: #FAF9F6; color: #23231F; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; font-size: 15px; line-height: 1.5 }
        main { max-width: 440px; margin: 0 auto; padding: 48px 20px }
        .card { background: #fff; border: 1px solid #E6E3DA; border-radius: 12px; padding: 22px }
        h1 { font-size: 22px; margin: 0 0 4px }
        .mu { color: #8FA08A; font-size: 13.5px }
        .tag { display: inline-block; padding: 1px 8px; border-radius: 4px; font-size: 12px; background: #F7ECD2; color: #8a6a14; margin-bottom: 12px }
        button, .btn { display: flex; align-items: center; justify-content: center; width: 100%; height: 44px; border-radius: 8px; border: 1px solid #E6E3DA; background: #fff; font: inherit; color: #23231F; cursor: pointer; margin-top: 8px; text-decoration: none }
        button.p, .btn.p { background: #2E4B34; border-color: #2E4B34; color: #fff }
        input { width: 100%; height: 44px; border: 1px solid #E6E3DA; border-radius: 8px; padding: 0 12px; font: inherit; margin-top: 8px }
        .big { font-size: 34px; font-weight: 700; color: #2E4B34; margin: 10px 0 }
      </style>
    </head>
    <body>
      <main><div class="card">${body}</div></main>
    </body>
  </html>`

export function createMockProviders(deps: Deps) {
  const { env, db } = deps
  const app = new Hono()
  const state = {
    codes: new Map<string, Code>(),
    tokens: new Map<string, Token>(),
    intents: new Map<string, Intent>(),
    posts: new Map<string, Post>(),
    claims: new Map<string, { transaction_id: string; amount: number }>(),
    faucetBudget: 1000,
    /** 测试用：让下一次发放请求返回指定状态码 */
    failNextClaim: null as null | { status: number; error?: string },
    /** 测试用：让下一次发帖请求返回指定状态码 */
    failNextPost: null as null | { status: number; error?: string },
  }

  const hidden = (q: Record<string, string>) => Object.entries(q).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}" />`)

  const issueCode = (c: { req: { query: (k: string) => string | undefined } }, who: { sub: string; handle: string; phone: string }, clientId: string) => {
    const code = randomToken()
    state.codes.set(code, {
      ...who,
      scope: c.req.query('scope') ?? '',
      clientId,
      redirectUri: c.req.query('redirect_uri') ?? '',
      challenge: c.req.query('code_challenge') ?? '',
      exp: deps.now() + 60_000,
    })
    return code
  }

  const redirectBack = (redirectUri: string, params: Record<string, string>) => {
    const u = new URL(redirectUri)
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
    return u.toString()
  }

  /** 换码：校验客户端、回调地址、一次性授权码和 PKCE */
  const exchange = async (c: { req: { parseBody: () => Promise<Record<string, unknown>> } }, client: { id: string; secret: string }) => {
    const f = (await c.req.parseBody()) as Record<string, string>
    if (f.client_id !== client.id || f.client_secret !== client.secret) return { error: 'invalid_client' as const }
    const code = state.codes.get(f.code)
    state.codes.delete(f.code)
    if (!code || f.grant_type !== 'authorization_code' || code.exp < deps.now() || code.clientId !== f.client_id || code.redirectUri !== f.redirect_uri || sha256url(f.code_verifier ?? '') !== code.challenge) {
      return { error: 'invalid_grant' as const }
    }
    const access = randomToken()
    state.tokens.set(access, { sub: code.sub, handle: code.handle, phone: code.phone, scope: code.scope })
    return { access, scope: code.scope }
  }

  const bearer = (c: { req: { header: (k: string) => string | undefined } }) => (c.req.header('Authorization') ?? '').replace(/^Bearer /, '')

  // ───────── Semi ─────────
  app.get('/mock/semi/oauth/authorize', (c) => {
    const q = c.req.query()
    if (q.client_id !== env.semi.clientId || q.redirect_uri !== env.semi.redirectUri || q.response_type !== 'code' || q.code_challenge_method !== 'S256' || !q.code_challenge || !q.state) {
      return c.html(page('Semi', html`<h1>授权请求无效</h1>`), 400)
    }
    const seeded = db.select().from(users).where(ne(users.nickname, '')).all().filter((u) => !u.semiSub || u.semiSub === u.id)
    return c.html(
      page(
        'Semi 登录（模拟）',
        html`<span class="tag">本地模拟</span>
          <h1>Semi 登录</h1>
          <div class="mu">孢子堆肥网络 申请读取你的账号标识和公开资料</div>
          <form method="get" action="/mock/semi/oauth/decide">
            ${hidden(q)} ${seeded.map((u) => html`<button name="as" value="${u.id}">${u.nickname} · ${u.role}</button>`)}
            <input name="handle" placeholder="新账号的昵称" maxlength="20" />
            <button class="p" name="as" value="">用新账号登录</button>
            <button name="deny" value="1">拒绝</button>
          </form>`,
      ),
    )
  })

  app.get('/mock/semi/oauth/decide', (c) => {
    const q = c.req.query()
    if (q.redirect_uri !== env.semi.redirectUri) return c.text('bad redirect', 400)
    if (q.deny) return c.redirect(redirectBack(q.redirect_uri, { error: 'access_denied', state: q.state }), 302)
    const seeded = q.as ? db.select().from(users).all().find((u) => u.id === q.as) : undefined
    const who = seeded ? { sub: seeded.id, handle: seeded.nickname, phone: seeded.phone ?? '' } : { sub: `mock${newId()}`, handle: (q.handle ?? '').trim(), phone: '' }
    return c.redirect(redirectBack(q.redirect_uri, { code: issueCode(c, who, q.client_id), state: q.state }), 302)
  })

  app.post('/mock/semi/oauth/token', async (c) => {
    const r = await exchange(c, { id: env.semi.clientId, secret: env.semi.clientSecret })
    if ('error' in r) return c.json({ result: 'fail', message: r.error }, 400)
    // 与真实 Semi 一致：没有 id_token
    return c.json({ access_token: r.access, token_type: 'Bearer', expires_in: 315360000, refresh_token: randomToken(), scope: r.scope })
  })

  app.get('/mock/semi/oauth/userinfo', (c) => {
    const t = state.tokens.get(bearer(c))
    if (!t) return c.json({ error: 'invalid_token' }, 401)
    const scopes = t.scope.split(' ')
    return c.json({
      sub: t.sub,
      scopes_granted: scopes,
      ...(scopes.includes('profile') ? { handle: t.handle, phone: t.phone || null, phone_verified: !!t.phone, email: null, email_verified: false } : {}),
    })
  })

  // ───────── 稻米 OAuth ─────────
  app.get('/mock/rice/oauth/authorize', (c) => {
    const q = c.req.query()
    if (q.client_id !== env.rice.clientId || q.redirect_uri !== env.rice.redirectUri || q.response_type !== 'code' || q.code_challenge_method !== 'S256' || !q.code_challenge || !q.state) {
      return c.html(page('稻米', html`<h1>授权请求无效</h1>`), 400)
    }
    return c.html(
      page(
        '稻米社区授权（模拟）',
        html`<span class="tag">本地模拟</span>
          <h1>稻米社区授权</h1>
          <div class="mu">孢子堆肥网络 申请：识别账号、读取公开资料、发布公开帖子</div>
          <form method="get" action="/mock/rice/oauth/decide">
            ${hidden(q)}
            <input name="handle" value="demo.xjdao" maxlength="30" />
            <button class="p" name="allow" value="all">同意</button>
            <button name="allow" value="login">只同意登录，不同意发帖</button>
            <button name="deny" value="1">拒绝</button>
          </form>`,
      ),
    )
  })

  app.get('/mock/rice/oauth/decide', (c) => {
    const q = c.req.query()
    if (q.redirect_uri !== env.rice.redirectUri) return c.text('bad redirect', 400)
    if (q.deny) return c.redirect(redirectBack(q.redirect_uri, { error: 'access_denied', state: q.state }), 302)
    const handle = (q.handle ?? 'demo.xjdao').trim() || 'demo.xjdao'
    const code = issueCode(c, { sub: `rice_${sha256url(handle).slice(0, 13)}`, handle, phone: '' }, q.client_id)
    if (q.allow === 'login') state.codes.get(code)!.scope = 'identity profile'
    return c.redirect(redirectBack(q.redirect_uri, { code, state: q.state }), 302)
  })

  app.post('/mock/rice/api/oauth/token', async (c) => {
    const r = await exchange(c, { id: env.rice.clientId, secret: env.rice.clientSecret })
    if ('error' in r) return c.json({ error: r.error }, 400)
    return c.json({ access_token: r.access, token_type: 'Bearer', expires_in: 900, scope: r.scope })
  })

  app.get('/mock/rice/api/oauth/userinfo', (c) => {
    const t = state.tokens.get(bearer(c))
    if (!t) return c.json({ error: 'invalid_token' }, 401)
    return c.json({ sub: t.sub, ...(t.scope.includes('profile') ? { handle: t.handle } : {}) })
  })

  // ───────── 稻米发帖 ─────────
  app.post('/mock/rice/v1/posts', async (c) => {
    if (state.failNextPost) {
      const f = state.failNextPost
      state.failNextPost = null
      return c.json({ error: f.error ?? 'unavailable' }, f.status as 400)
    }
    const t = state.tokens.get(bearer(c))
    if (!t) return c.json({ error: 'invalid_token' }, 401)
    if (!t.scope.split(' ').includes('posts:write')) return c.json({ error: 'insufficient_scope' }, 403)
    const key = c.req.header('Idempotency-Key') ?? ''
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(key)) return c.json({ error: 'invalid_idempotency_key' }, 400)
    const raw = await c.req.text()
    let body: { text?: string; article?: { url?: string; title?: string; description?: string } }
    try {
      body = JSON.parse(raw)
    } catch {
      return c.json({ error: 'invalid_request' }, 400)
    }
    const text = body.text ?? ''
    if ([...text].length > 300 || (!text && !body.article?.url)) return c.json({ error: 'invalid_request' }, 422)
    if (body.article?.url && !/^https?:\/\//.test(body.article.url)) return c.json({ error: 'invalid_request' }, 422)
    if (text.includes('违禁')) return c.json({ error: 'content_blocked' }, 422)
    const scopeKey = `${t.sub}:${key}`
    const prev = state.posts.get(scopeKey)
    if (prev && prev.body !== raw) return c.json({ error: 'idempotency_conflict' }, 409)
    const post = prev ?? { id: newId(), key, body: raw, author: t.handle, text, article: body.article ?? null }
    state.posts.set(scopeKey, post)
    return c.json({ uri: `at://${t.sub}/app.bsky.feed.post/${post.id}`, cid: `cid-${post.id}`, post_url: `${env.rice.url}/posts/${post.id}` }, 201)
  })

  app.get('/mock/rice/posts/:id', (c) => {
    const post = [...state.posts.values()].find((p) => p.id === c.req.param('id'))
    if (!post) return c.html(page('稻米社区', html`<h1>帖子不存在</h1>`), 404)
    return c.html(
      page(
        '稻米社区（模拟）',
        html`<span class="tag">本地模拟</span>
          <div class="mu">@${post.author}</div>
          <p>${post.text}</p>
          ${post.article?.url ? html`<a class="btn" href="${post.article.url}">${post.article.title ?? post.article.url}</a><div class="mu">${post.article.description ?? ''}</div>` : ''}`,
      ),
    )
  })

  // ───────── 稻米积分支付 ─────────
  const intentView = (i: Intent, withCheckout: boolean) => ({
    data: {
      id: i.id,
      external_order_id: i.external_order_id,
      status: i.status,
      point_id: i.point_id,
      amount: i.amount,
      expires_at: i.expires_at,
      ...(i.transaction_id ? { transaction_id: i.transaction_id } : {}),
      ...(withCheckout ? { checkout_url: `${env.rice.checkoutOrigin}/mock/rice/point-checkout/${i.checkoutToken}` } : {}),
    },
  })
  const expire = (i: Intent) => {
    if (i.status === 'pending' && Date.parse(i.expires_at) < deps.now()) i.status = 'expired'
    return i
  }

  app.post('/mock/rice/v1/payment-intents', async (c) => {
    if (bearer(c) !== env.rice.paymentKey) return c.json({ error: 'invalid_app_credential' }, 401)
    const body = (await c.req.json().catch(() => null)) as { external_order_id?: unknown; amount?: unknown } | null
    const ext = body?.external_order_id
    const amount = body?.amount
    if (typeof ext !== 'string' || !ext.trim() || ext.length > 255 || typeof amount !== 'string' || !/^[1-9][0-9]{0,18}$/.test(amount)) return c.json({ error: 'invalid_order' }, 422)
    const prev = [...state.intents.values()].find((i) => i.external_order_id === ext)
    if (prev) return prev.amount === amount ? c.json(intentView(expire(prev), true), 201) : c.json({ error: 'idempotency_conflict' }, 409)
    const intent: Intent = {
      id: newId('pi'),
      external_order_id: ext,
      status: 'pending',
      point_id: env.rice.pointId,
      amount,
      expires_at: new Date(deps.now() + 30 * 60_000).toISOString(),
      checkoutToken: randomToken(),
    }
    state.intents.set(intent.id, intent)
    return c.json(intentView(intent, true), 201)
  })

  app.get('/mock/rice/v1/payment-intents/:id', (c) => {
    if (bearer(c) !== env.rice.paymentKey) return c.json({ error: 'invalid_app_credential' }, 401)
    const i = state.intents.get(c.req.param('id'))
    return i ? c.json(intentView(expire(i), false)) : c.json({ error: 'not_found' }, 404)
  })

  // ───────── 稻米应用钱包（Faucet）─────────
  app.post('/mock/rice/v1/faucet-apps/:id/claims', async (c) => {
    if (state.failNextClaim) {
      const f = state.failNextClaim
      state.failNextClaim = null
      return c.json({ error: f.error ?? 'unavailable' }, f.status as 400)
    }
    if (c.req.param('id') !== env.rice.faucetAppId || bearer(c) !== env.rice.faucetKey) return c.json({ error: 'invalid_credential' }, 401)
    const body = (await c.req.json().catch(() => null)) as { user_id?: unknown } | null
    if (typeof body?.user_id !== 'string' || !body.user_id) return c.json({ error: 'invalid_request' }, 422)
    // 每个稻米账号终身一次，重复领取返回原交易
    const prev = state.claims.get(body.user_id)
    if (prev) return c.json({ data: prev })
    if (state.faucetBudget < env.rice.faucetAmount) return c.json({ error: 'budget_exhausted' }, 409)
    state.faucetBudget -= env.rice.faucetAmount
    const claim = { transaction_id: newId('tx'), amount: env.rice.faucetAmount }
    state.claims.set(body.user_id, claim)
    return c.json({ data: claim })
  })

  const byCheckout = (token: string) => [...state.intents.values()].find((i) => i.checkoutToken === token)

  app.get('/mock/rice/point-checkout/:token', (c) => {
    const i = byCheckout(c.req.param('token'))
    if (!i) return c.html(page('稻米收银台', html`<h1>订单不存在</h1>`), 404)
    expire(i)
    const back = `${env.publicBaseUrl}/exchange/return?rice_order_id=${i.id}`
    const statusText = { succeeded: '已付款', canceled: '已取消', expired: '已过期', pending: '' }[i.status]
    return c.html(
      page(
        '稻米收银台（模拟）',
        html`<span class="tag">本地模拟</span>
          <h1>稻米收银台</h1>
          <div class="mu">付给 孢子堆肥网络</div>
          <div class="big">${i.amount} 稻米</div>
          ${i.status === 'pending'
            ? html`<form method="post"><button class="p" name="do" value="pay">确认付款</button><button name="do" value="cancel">取消</button></form>`
            : html`<div>${statusText}</div><a class="btn p" href="${back}">返回应用</a>`}`,
      ),
    )
  })

  app.post('/mock/rice/point-checkout/:token', async (c) => {
    const i = byCheckout(c.req.param('token'))
    if (!i) return c.text('not found', 404)
    const f = await c.req.parseBody()
    if (expire(i).status === 'pending') {
      if (f.do === 'pay') control.pay(i.id)
      else i.status = 'canceled'
    }
    return c.redirect(`/mock/rice/point-checkout/${i.checkoutToken}`, 303)
  })

  /** 测试用的直接操作入口 */
  const control = {
    state,
    pay(intentId: string) {
      const i = state.intents.get(intentId)
      if (i && i.status === 'pending') {
        i.status = 'succeeded'
        i.transaction_id = newId('tx')
      }
    },
    cancel(intentId: string) {
      const i = state.intents.get(intentId)
      if (i && i.status === 'pending') i.status = 'canceled'
    },
  }

  return { app, control }
}

import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { sessions, users } from '../src/db/schema.js'
import { setup } from './helpers.js'

describe('Semi 登录', () => {
  it('发起授权时带 PKCE S256 和 state，跳到 Semi 同意页', async () => {
    const t = setup()
    const res = await t.client().get('/auth/semi/start?next=/record')
    expect(res.status).toBe(303)
    const u = new URL(res.headers.get('Location')!)
    expect(u.origin + u.pathname).toBe('http://localhost:5173/mock/semi/oauth/authorize')
    expect(u.searchParams.get('response_type')).toBe('code')
    expect(u.searchParams.get('scope')).toBe('openid profile')
    expect(u.searchParams.get('code_challenge_method')).toBe('S256')
    expect(u.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(u.searchParams.get('state')).toBeTruthy()
  })

  it('首次登录即注册，并回到原目标页', async () => {
    const t = setup()
    const c = t.client()
    const res = await c.login('', '/record')
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('/record')
    const me = await c.json('GET', '/api/me')
    expect(me.user.role).toBe('member')
    expect(me.user.nickname).toBe('新邻居')
  })

  it('同一个 Semi 账号再次登录是同一个用户', async () => {
    const t = setup()
    const a = await t.as('m_zhou')
    const b = await t.as('m_zhou')
    expect((await a.json('GET', '/api/me')).user.id).toBe('m_zhou')
    expect((await b.json('GET', '/api/me')).user.id).toBe('m_zhou')
    expect(t.db.select().from(users).where(eq(users.id, 'm_zhou')).get()!.semiSub).toBe('m_zhou')
  })

  it('next 只接受站内路径', async () => {
    const t = setup()
    const res = await t.client().login('', '//evil.example/x')
    expect(res.headers.get('Location')).toBe('/')
  })

  it('state 只能用一次', async () => {
    const t = setup()
    const c = t.client()
    const start = await c.get('/auth/semi/start')
    const stateCookie = c.cookies.get('oauth_semi')!
    const decide = await c.get(`/mock/semi/oauth/decide${new URL(start.headers.get('Location')!).search}&as=m_zhou`)
    const callback = c.local(decide)
    expect((await c.get(callback)).headers.get('Location')).toBe('/')
    // 重放同一个回调
    const replay = t.client()
    replay.cookies.set('oauth_semi', stateCookie)
    expect((await replay.get(callback)).headers.get('Location')).toBe('/login?error=state')
    expect((await replay.json('GET', '/api/me')).user).toBeNull()
  })

  it('state 与发起的浏览器不一致时拒绝', async () => {
    const t = setup()
    const victim = t.client()
    const start = await victim.get('/auth/semi/start')
    const decide = await victim.get(`/mock/semi/oauth/decide${new URL(start.headers.get('Location')!).search}&as=m_admin`)
    const other = t.client()
    const res = await other.get(victim.local(decide))
    expect(res.headers.get('Location')).toBe('/login?error=state')
  })

  it('state 过期后拒绝', async () => {
    const t = setup()
    const c = t.client()
    const start = await c.get('/auth/semi/start')
    const decide = await c.get(`/mock/semi/oauth/decide${new URL(start.headers.get('Location')!).search}&as=m_zhou`)
    t.advance(11 * 60_000)
    expect((await c.get(c.local(decide))).headers.get('Location')).toBe('/login?error=state')
  })

  it('用户拒绝授权时不建立会话', async () => {
    const t = setup()
    const c = t.client()
    const start = await c.get('/auth/semi/start')
    const decide = await c.get(`/mock/semi/oauth/decide${new URL(start.headers.get('Location')!).search}&deny=1`)
    expect((await c.get(c.local(decide))).headers.get('Location')).toBe('/login?error=denied')
    expect(c.cookies.has('sid')).toBe(false)
  })

  it('授权码无效时换码失败', async () => {
    const t = setup()
    const c = t.client()
    const start = await c.get('/auth/semi/start')
    const state = new URL(start.headers.get('Location')!).searchParams.get('state')
    expect((await c.get(`/auth/semi/callback?code=forged&state=${state}`)).headers.get('Location')).toBe('/login?error=exchange')
  })

  it('重复的回调参数被拒绝', async () => {
    const t = setup()
    const c = t.client()
    const start = await c.get('/auth/semi/start')
    const state = new URL(start.headers.get('Location')!).searchParams.get('state')
    expect((await c.get(`/auth/semi/callback?code=a&code=b&state=${state}`)).headers.get('Location')).toBe('/login?error=state')
  })

  it('会话长期有效并滑动续期，退出后失效', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    const day = 86400_000
    t.advance(45 * day)
    expect((await c.json('GET', '/api/me')).user.id).toBe('m_zhou') // 剩余不足 60 天，续到 90 天
    t.advance(80 * day)
    expect((await c.json('GET', '/api/me')).user.id).toBe('m_zhou')
    expect((await c.post('/api/auth/logout')).status).toBe(200)
    expect((await c.json('GET', '/api/me')).user).toBeNull()
    expect(t.db.select().from(sessions).all().length).toBe(0)
  })

  it('会话超过 90 天没用就过期', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    t.advance(91 * 86400_000)
    expect((await c.json('GET', '/api/me')).user).toBeNull()
  })

  it('跨站来源的修改请求被拒绝', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    const res = await c.req('PATCH', '/api/me', { visibility: 'anonymous' }, { Origin: 'https://evil.example' })
    expect(res.status).toBe(403)
    expect((await c.req('PATCH', '/api/me', { visibility: 'anonymous' }, { Origin: 'http://localhost:5173' })).status).toBe(200)
  })

  it('ADMIN_SEMI_SUBS 里的账号登录后是管理员', async () => {
    const t = setup({ ADMIN_SEMI_SUBS: 'm_xiaolin' })
    const c = await t.as('m_xiaolin')
    expect((await c.json('GET', '/api/me')).user.role).toBe('admin')
  })
})

describe('模拟开关按服务区分', () => {
  it('填了真实 Semi 凭据时走真实 Semi，稻米继续用模拟', async () => {
    const t = setup({ SEMI_CLIENT_ID: 'real-client', SEMI_CLIENT_SECRET: 'real-secret' })
    expect(t.env.semi.mock).toBe(false)
    expect(t.env.rice.mock).toBe(true)
    const res = await t.client().get('/auth/semi/start?next=/record')
    const u = new URL(res.headers.get('Location')!)
    expect(u.origin + u.pathname).toBe('https://www.semi.im/oauth/authorize')
    expect(u.searchParams.get('client_id')).toBe('real-client')
    expect(u.searchParams.get('redirect_uri')).toBe('http://localhost:5173/auth/semi/callback')
    // 模拟的 Semi 页面不再开放
    expect((await t.client().get('/mock/semi/oauth/authorize?client_id=real-client')).status).toBe(404)
  })
})

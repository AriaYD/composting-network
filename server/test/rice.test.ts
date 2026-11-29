import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { fertilityLedger, riceExchangeOrders, ricePublications } from '../src/db/schema.js'
import { settleOrder } from '../src/services/exchange.js'
import { setup } from './helpers.js'

type T = ReturnType<typeof setup>
const intentOf = (t: T, orderId: string) => [...t.mock.state.intents.values()].find((i) => i.external_order_id === orderId)!
const ledgerOf = (t: T, orderId: string) => t.db.select().from(fertilityLedger).where(eq(fertilityLedger.refId, orderId)).all()

describe('稻米兑换肥力', () => {
  it('默认 1 稻米 = 50 肥力，下单后跳到稻米收银台', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    const info = await c.json('GET', '/api/exchange')
    expect(info).toMatchObject({ enabled: true, rate: 50, orders: [] })
    const order = await c.json('POST', '/api/exchange/orders', { riceAmount: 2 })
    expect(order.fertility).toBe(100)
    expect(order.checkoutUrl).toMatch(/^http:\/\/localhost:5173\/mock\/rice\/point-checkout\//)
    const intent = intentOf(t, order.id)
    expect(intent).toMatchObject({ amount: '2', status: 'pending' }) // 金额是整数字符串
    // 还没付款时不入账
    expect((await c.json('POST', `/api/exchange/orders/${order.id}/refresh`)).status).toBe('pending')
    expect(ledgerOf(t, order.id)).toHaveLength(0)
  })

  it('付款后回跳入账，流水标明稻米兑换', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    const before = (await c.json('GET', '/api/me/overview')).stats.fertility
    const order = await c.json('POST', '/api/exchange/orders', { riceAmount: 3 })
    const intent = intentOf(t, order.id)
    t.mock.pay(intent.id)
    const back = await c.get(`/exchange/return?rice_order_id=${intent.id}`)
    expect(back.headers.get('Location')).toBe('/mine?exchange=ok')
    const me = await c.json('GET', '/api/me/overview')
    expect(me.stats.fertility).toBe(before + 150)
    expect(me.records[0]).toMatchObject({ text: '稻米兑换 3 稻米', amount: 150, source: 'exchange' })
    expect((await c.json('GET', '/api/exchange')).orders[0]).toMatchObject({ riceAmount: 3, fertility: 150, status: 'succeeded' })
  })

  it('回跳、手动刷新、后台轮询同时到达也只入账一次', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    const order = await c.json('POST', '/api/exchange/orders', { riceAmount: 1 })
    const intent = intentOf(t, order.id)
    t.mock.pay(intent.id)
    const row = t.db.select().from(riceExchangeOrders).where(eq(riceExchangeOrders.id, order.id)).get()!
    await Promise.all([
      c.get(`/exchange/return?rice_order_id=${intent.id}`),
      c.get(`/exchange/return?rice_order_id=${intent.id}`),
      c.post(`/api/exchange/orders/${order.id}/refresh`),
      settleOrder(t.deps, row),
      settleOrder(t.deps, row),
    ])
    await c.get(`/exchange/return?rice_order_id=${intent.id}`)
    expect(ledgerOf(t, order.id)).toHaveLength(1)
    expect(ledgerOf(t, order.id)[0].amount).toBe(50)
  })

  it('金额、积分资产、外部订单号对不上时不入账', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    for (const tamper of [(i: any) => (i.amount = '999'), (i: any) => (i.point_id = 'otherpoint'), (i: any) => (i.external_order_id = 'someone-else'), (i: any) => delete i.transaction_id]) {
      const order = await c.json('POST', '/api/exchange/orders', { riceAmount: 1 })
      const intent = intentOf(t, order.id)
      t.mock.pay(intent.id)
      tamper(intent)
      await c.get(`/exchange/return?rice_order_id=${intent.id}`)
      expect(ledgerOf(t, order.id)).toHaveLength(0)
      expect(t.db.select().from(riceExchangeOrders).where(eq(riceExchangeOrders.id, order.id)).get()!.status).toBe('pending')
    }
  })

  it('取消和过期的订单不入账', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    const a = await c.json('POST', '/api/exchange/orders', { riceAmount: 1 })
    t.mock.cancel(intentOf(t, a.id).id)
    expect((await c.get(`/exchange/return?rice_order_id=${intentOf(t, a.id).id}`)).headers.get('Location')).toBe('/mine?exchange=failed')
    const b = await c.json('POST', '/api/exchange/orders', { riceAmount: 1 })
    t.advance(31 * 60_000)
    expect((await c.json('POST', `/api/exchange/orders/${b.id}/refresh`)).status).toBe('expired')
    expect(ledgerOf(t, a.id).length + ledgerOf(t, b.id).length).toBe(0)
  })

  it('数量必须是 1–10000 的整数', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    for (const riceAmount of [0, -1, 1.5, 10001, '5']) expect((await c.post('/api/exchange/orders', { riceAmount })).status).toBe(400)
  })

  it('只能刷新自己的订单；未知的回跳订单号不入账', async () => {
    const t = setup()
    const order = await (await t.as('m_nana')).json('POST', '/api/exchange/orders', { riceAmount: 1 })
    expect((await (await t.as('m_zhou')).post(`/api/exchange/orders/${order.id}/refresh`)).status).toBe(404)
    expect((await t.client().get('/exchange/return?rice_order_id=forged')).headers.get('Location')).toBe('/mine?exchange=failed')
  })

  it('管理员调整比例只影响之后的订单', async () => {
    const t = setup()
    const c = await t.as('m_nana')
    const old = await c.json('POST', '/api/exchange/orders', { riceAmount: 1 })
    const admin = await t.as('m_admin')
    expect((await admin.put('/api/admin/settings', { riceRate: 0 })).status).toBe(400)
    expect(await admin.json('PUT', '/api/admin/settings', { riceRate: 80 })).toEqual({ riceRate: 80 })
    expect((await c.json('GET', '/api/me')).config.riceRate).toBe(80)
    const fresh = await c.json('POST', '/api/exchange/orders', { riceAmount: 1 })
    expect(fresh.fertility).toBe(80)
    t.mock.pay(intentOf(t, old.id).id)
    await c.post(`/api/exchange/orders/${old.id}/refresh`)
    expect(ledgerOf(t, old.id)[0].amount).toBe(50)
  })

  it('没有配置支付密钥时兑换关闭', async () => {
    const t = setup({ MOCK_PROVIDERS: '0', SEMI_CLIENT_ID: 'x' })
    expect((await t.client().json('GET', '/api/me')).config.riceEnabled).toBe(false)
  })
})

describe('发布到稻米社区', () => {
  /** 管理员完成稻米授权；allow 为 login 时只同意登录不同意发帖 */
  const authorize = async (t: T, c: Awaited<ReturnType<T['as']>>, allow = 'all') => {
    const start = await c.get('/auth/rice/start?next=/workbench/admin')
    const u = new URL(start.headers.get('Location')!)
    expect(u.pathname).toBe('/mock/rice/oauth/authorize')
    expect(u.searchParams.get('scope')).toBe('identity profile posts:write')
    expect(u.searchParams.get('code_challenge_method')).toBe('S256')
    const decide = await c.get(`/mock/rice/oauth/decide${u.search}&allow=${allow}&handle=admin.xjdao`)
    return c.get(c.local(decide))
  }

  it('没有稻米授权时要求先授权', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    const res = await admin.post('/api/admin/rice/publish', { type: 'activity', id: 'act_1', text: '周六一起翻堆' })
    expect([res.status, (await res.json()).error]).toEqual([401, 'rice_auth_required'])
    expect((await t.client().get('/auth/rice/start')).status).toBe(401)
    expect((await (await t.as('m_zhou')).get('/auth/rice/start')).status).toBe(403)
  })

  it('授权后发布，帖子带指回本站的链接卡片', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    expect((await authorize(t, admin)).headers.get('Location')).toBe('/workbench/admin?rice=ok')
    const status = await admin.json('GET', '/api/admin/rice')
    expect(status).toMatchObject({ enabled: true, authorized: true, handle: 'admin.xjdao' })
    expect(status.candidates.map((x: any) => x.type)).toEqual(expect.arrayContaining(['activity', 'task', 'news']))
    expect(status.candidates.some((x: any) => x.id === 'task_h1')).toBe(false) // 已结束的任务不可发布

    const { postUrl } = await admin.json('POST', '/api/admin/rice/publish', { type: 'activity', id: 'act_1', text: '周六一起翻堆' })
    expect(postUrl).toMatch(/\/mock\/rice\/posts\//)
    const post = [...t.mock.state.posts.values()][0]
    expect(JSON.parse(post.body)).toEqual({ text: '周六一起翻堆', article: { url: 'http://localhost:5173/activities/act_1', title: '冬季翻堆日', description: '一起把堆体翻松、补干料，顺便测温做记录。' } })
    expect((await t.client().json('GET', '/api/feed/activities/act_1')).rice).toEqual({ postUrl })
    expect((await admin.json('GET', '/api/admin/rice')).candidates.find((x: any) => x.id === 'act_1').postUrl).toBe(postUrl)
  })

  it('同一条内容只能发布一次', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await authorize(t, admin)
    await admin.post('/api/admin/rice/publish', { type: 'task', id: 'task_2', text: '需要帮手' })
    const again = await admin.post('/api/admin/rice/publish', { type: 'task', id: 'task_2', text: '需要帮手' })
    expect([again.status, (await again.json()).error]).toEqual([409, 'already_published'])
    expect(t.mock.state.posts.size).toBe(1)
  })

  it('稻米暂时不可用时用同一个幂等键重试，不会发出两条', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await authorize(t, admin)
    t.mock.state.failNextPost = { status: 503 }
    expect((await admin.post('/api/admin/rice/publish', { type: 'news', id: 'news_1', text: '十一月小结' })).status).toBe(200)
    expect(t.mock.state.posts.size).toBe(1)
  })

  it('失败后用同样的正文再发，沿用原来的幂等键', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await authorize(t, admin)
    t.mock.state.failNextPost = { status: 400, error: 'invalid_request' }
    expect((await admin.post('/api/admin/rice/publish', { type: 'news', id: 'news_2', text: '才村站' })).status).toBe(400)
    const key = t.db.select().from(ricePublications).where(eq(ricePublications.targetId, 'news_2')).get()!.idempotencyKey
    expect((await admin.post('/api/admin/rice/publish', { type: 'news', id: 'news_2', text: '才村站' })).status).toBe(200)
    expect([...t.mock.state.posts.values()][0].key).toBe(key)
    expect((await t.client().json('GET', '/api/news/news_2')).rice.postUrl).toBeTruthy()
  })

  it('内容没通过稻米检查时给出明确错误，且不算已发布', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await authorize(t, admin)
    const res = await admin.post('/api/admin/rice/publish', { type: 'activity', id: 'act_2', text: '违禁内容' })
    expect([res.status, (await res.json()).error]).toEqual([400, 'content_blocked'])
    expect((await t.client().json('GET', '/api/feed/activities/act_2')).rice).toBeNull()
    expect((await admin.post('/api/admin/rice/publish', { type: 'activity', id: 'act_2', text: '欢迎来玩' })).status).toBe(200)
  })

  it('稻米授权 15 分钟后过期，需要重新授权', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await authorize(t, admin)
    t.advance(15 * 60_000)
    expect((await admin.json('GET', '/api/admin/rice')).authorized).toBe(false)
    expect((await admin.post('/api/admin/rice/publish', { type: 'activity', id: 'act_1', text: '' })).status).toBe(401)
  })

  it('用户没同意发帖权限或拒绝授权时不保存令牌', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    expect((await authorize(t, admin, 'login')).headers.get('Location')).toBe('/workbench/admin?rice=noscope')
    expect((await admin.json('GET', '/api/admin/rice')).authorized).toBe(false)
    const start = await admin.get('/auth/rice/start?next=/workbench/admin')
    const decide = await admin.get(`/mock/rice/oauth/decide${new URL(start.headers.get('Location')!).search}&deny=1`)
    expect((await admin.get(admin.local(decide))).headers.get('Location')).toBe('/workbench/admin?rice=denied')
  })

  it('授权回调必须回到发起它的管理员会话', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    const start = await admin.get('/auth/rice/start?next=/workbench/admin')
    const decide = await admin.get(`/mock/rice/oauth/decide${new URL(start.headers.get('Location')!).search}&allow=all`)
    const other = await t.as('m_zhou')
    other.cookies.set('oauth_rice', admin.cookies.get('oauth_rice')!)
    expect((await other.get(admin.local(decide))).headers.get('Location')).toBe('/workbench/admin?rice=failed')
    expect((await admin.json('GET', '/api/admin/rice')).authorized).toBe(false)
  })

  it('正文最多 300 字；不存在的内容不能发布', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await authorize(t, admin)
    expect((await admin.post('/api/admin/rice/publish', { type: 'activity', id: 'act_1', text: '字'.repeat(301) })).status).toBe(400)
    expect((await admin.post('/api/admin/rice/publish', { type: 'activity', id: 'nope', text: '' })).status).toBe(404)
  })
})

describe('肥力兑换稻米', () => {
  /** 普通用户绑定稻米账号（只识别身份，不申请发帖权限） */
  const bind = async (c: Awaited<ReturnType<T['as']>>, handle: string) => {
    const start = await c.get('/auth/rice/start?purpose=bind&next=/mine')
    const u = new URL(start.headers.get('Location')!)
    expect(u.searchParams.get('scope')).toBe('identity profile')
    const decide = await c.get(`/mock/rice/oauth/decide${u.search}&allow=all&handle=${handle}`)
    return c.get(c.local(decide))
  }
  const give = (t: T, userId: string, amount: number) =>
    t.db.insert(fertilityLedger).values({ id: `gift_${userId}_${amount}`, userId, amount, source: 'exchange', refId: `gift_${userId}_${amount}`, text: '稻米兑换', date: '2026-11-29', createdAt: t.deps.now() }).run()

  it('没绑定稻米账号时要求先绑定；成员也可以绑定', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    const info = (await c.json('GET', '/api/exchange')).redeem
    expect(info).toMatchObject({ enabled: true, riceAmount: 1, fertility: 50, balance: 15, bound: false, status: null })
    const res = await c.post('/api/exchange/redeem')
    expect([res.status, (await res.json()).error]).toEqual([400, 'rice_bind_required'])
    expect((await bind(c, 'zhou.xjdao')).headers.get('Location')).toBe('/mine?rice=bound')
    expect((await c.json('GET', '/api/exchange')).redeem).toMatchObject({ bound: true, handle: 'zhou.xjdao' })
    // 绑定不会给成员发帖授权
    expect((await c.post('/api/admin/rice/publish', { type: 'activity', id: 'act_1', text: '' })).status).toBe(403)
  })

  it('肥力不够时不能兑换，也不扣肥力', async () => {
    const t = setup()
    const c = await t.as('m_zhou') // 15 肥力，需要 50
    await bind(c, 'zhou.xjdao')
    const res = await c.post('/api/exchange/redeem')
    expect([res.status, (await res.json()).error]).toEqual([400, 'insufficient_fertility'])
    expect((await c.json('GET', '/api/me/overview')).stats.fertility).toBe(15)
    expect(t.mock.state.claims.size).toBe(0)
  })

  it('兑换成功：扣 50 肥力，稻米发放 1，流水有记录，排行不受影响', async () => {
    const t = setup()
    give(t, 'm_zhou', 100)
    const c = await t.as('m_zhou')
    await bind(c, 'zhou.xjdao')
    expect(await c.json('POST', '/api/exchange/redeem')).toEqual({ status: 'succeeded', riceAmount: 1, fertility: 50 })
    expect(t.mock.state.claims.size).toBe(1)
    const me = await c.json('GET', '/api/me/overview')
    expect(me.stats.fertility).toBe(15 + 100 - 50)
    expect(me.records[0]).toMatchObject({ text: '兑换稻米 1 稻米', amount: -50, source: 'redeem' })
    expect((await c.json('GET', '/api/exchange')).redeem).toMatchObject({ status: 'succeeded', balance: 65 })
    const rank = await t.client().json('GET', '/api/rank')
    expect(rank.person.find((r: any) => r.user.name === '示例·老周').fertility).toBe(15)
  })

  it('每个账号只能兑换一次，并发也只扣一次、只发一次', async () => {
    const t = setup()
    give(t, 'm_zhou', 500)
    const c = await t.as('m_zhou')
    await bind(c, 'zhou.xjdao')
    const results = await Promise.all(Array.from({ length: 5 }, () => c.post('/api/exchange/redeem')))
    expect(results.filter((r) => r.status === 200).length).toBeGreaterThanOrEqual(1)
    const again = await c.post('/api/exchange/redeem')
    expect([again.status, (await again.json()).error]).toEqual([409, 'already_redeemed'])
    expect(t.mock.state.claims.size).toBe(1)
    expect((await c.json('GET', '/api/me/overview')).stats.fertility).toBe(15 + 500 - 50)
    expect(t.db.select().from(fertilityLedger).where(eq(fertilityLedger.source, 'redeem')).all()).toHaveLength(1)
  })

  it('一个稻米账号只能绑定一个本站账号', async () => {
    const t = setup()
    const a = await t.as('m_zhou')
    const b = await t.as('m_xiaoman')
    await bind(a, 'same.xjdao')
    expect((await bind(b, 'same.xjdao')).headers.get('Location')).toBe('/mine?rice=taken')
    expect((await b.json('GET', '/api/exchange')).redeem.bound).toBe(false)
  })

  it('稻米额度用完时退回肥力，可以以后再试', async () => {
    const t = setup()
    give(t, 'm_zhou', 100)
    const c = await t.as('m_zhou')
    await bind(c, 'zhou.xjdao')
    t.mock.state.faucetBudget = 0
    const res = await c.post('/api/exchange/redeem')
    expect([res.status, (await res.json()).error]).toEqual([409, 'budget_exhausted'])
    expect((await c.json('GET', '/api/me/overview')).stats.fertility).toBe(115)
    expect((await c.json('GET', '/api/exchange')).redeem.status).toBeNull()
    t.mock.state.faucetBudget = 10
    expect((await c.post('/api/exchange/redeem')).status).toBe(200)
  })

  it('稻米超时或出错时保留这一笔，重试不会重复扣肥力', async () => {
    const t = setup()
    give(t, 'm_zhou', 100)
    const c = await t.as('m_zhou')
    await bind(c, 'zhou.xjdao')
    t.mock.state.failNextClaim = { status: 503 }
    expect((await c.post('/api/exchange/redeem')).status).toBe(502)
    expect((await c.json('GET', '/api/me/overview')).stats.fertility).toBe(65) // 已预扣
    expect((await c.json('GET', '/api/exchange')).redeem.status).toBe('pending')
    expect((await c.post('/api/exchange/redeem')).status).toBe(200)
    expect((await c.json('GET', '/api/me/overview')).stats.fertility).toBe(65)
    expect(t.mock.state.claims.size).toBe(1)
  })

  it('没有配置应用钱包时兑换关闭', async () => {
    const t = setup({ RICE_CLIENT_ID: 'real', RICE_CLIENT_SECRET: 'real', RICE_PAYMENT_KEY: 'k', RICE_POINT_ID: 'p' })
    const c = await t.as('m_zhou')
    expect((await c.json('GET', '/api/exchange')).redeem.enabled).toBe(false)
    expect((await c.post('/api/exchange/redeem')).status).toBe(400)
  })

  it('未登录不能绑定或兑换', async () => {
    const t = setup()
    expect((await t.client().get('/auth/rice/start?purpose=bind')).status).toBe(401)
    expect((await t.client().post('/api/exchange/redeem')).status).toBe(401)
  })
})

import { describe, expect, it } from 'vitest'
import { setup } from './helpers.js'

const task = (extra: Record<string, unknown> = {}) => ({ title: '帮忙筛肥', type: '翻堆帮手', stationId: 'st_xizhou', timeText: '周六 10:00', need: 1, reward: 'f3', description: '', ...extra })

describe('权限矩阵', () => {
  // [方法, 路径, 请求体, 允许的角色]
  const cases: [string, string, unknown, string[]][] = [
    ['GET', '/api/workbench/host', undefined, ['host', 'admin']],
    ['GET', '/api/workbench/expert', undefined, ['expert', 'admin']],
    ['GET', '/api/workbench/admin', undefined, ['admin']],
    ['GET', '/api/admin/review', undefined, ['admin']],
    ['GET', '/api/admin/settings', undefined, ['admin']],
    ['PUT', '/api/admin/settings', { riceRate: 60 }, ['admin']],
    ['GET', '/api/admin/rice', undefined, ['admin']],
    ['POST', '/api/admin/applications/ja2/handle', {}, ['admin']],
    ['POST', '/api/feed/activities', { title: '活动', date: '2026-12-30' }, ['admin']],
    ['POST', '/api/news', { title: '近况', tag: '月度近况', body: [{ type: 'p', text: '正文' }] }, ['admin']],
    ['POST', '/api/knowledge', { category: 'hot', title: '新卡片', meta: '原理' }, ['expert', 'admin']],
    ['POST', '/api/answers/qr2/endorse', { endorsed: true }, ['expert', 'admin']],
  ]
  const actors: Record<string, string> = { member: 'm_xiaoman', host: 'm_zhou', expert: 'm_chen', admin: 'm_admin' }

  for (const [method, path, body, allowed] of cases) {
    it(`${method} ${path} 只允许 ${allowed.join('、')}`, async () => {
      const t = setup()
      expect((await t.client().req(method, path, body)).status).toBe(401)
      for (const [role, id] of Object.entries(actors)) {
        const res = await (await t.as(id)).req(method, path, body)
        expect([role, res.status]).toEqual([role, allowed.includes(role) ? 200 : 403])
      }
    })
  }

  it('需要登录的操作，访客一律 401', async () => {
    const t = setup()
    const c = t.client()
    for (const [method, path, body] of [
      ['POST', '/api/tasks', task()],
      ['POST', '/api/tasks/task_2/claim', {}],
      ['POST', '/api/questions', { title: '问题' }],
      ['POST', '/api/questions/q3/answers', { text: '回答' }],
      ['POST', '/api/feed/activities/act_1/signup', {}],
      ['POST', '/api/news/news_1/like', {}],
      ['POST', '/api/applications', { identity: 'member', nickname: 'a', area: 'b' }],
      ['POST', '/api/events', { title: 'a', city: 'b', date: '2026-12-30' }],
      ['GET', '/api/me/overview', undefined],
      ['GET', '/api/exchange', undefined],
      ['POST', '/api/exchange/orders', { riceAmount: 1 }],
    ] as const) {
      expect([path, (await c.req(method, path, body)).status]).toEqual([path, 401])
    }
  })

  it('公开页面访客可看', async () => {
    const t = setup()
    for (const path of ['/api/map', '/api/rank', '/api/stations/st_xizhou', '/api/stations/pt_coffee', '/api/feed/activities', '/api/news', '/api/news/news_1', '/api/knowledge', '/api/events', '/api/tasks', '/api/questions', '/api/me']) {
      expect([path, (await t.client().get(path)).status]).toEqual([path, 200])
    }
  })
})

describe('动态', () => {
  it('报名和取消报名可重复调用', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    const before = (await c.json('GET', '/api/feed/activities')).items.find((a: any) => a.id === 'act_1').signups
    expect(await c.json('POST', '/api/feed/activities/act_1/signup')).toEqual({ signed: true, signups: before + 1 })
    expect(await c.json('POST', '/api/feed/activities/act_1/signup')).toEqual({ signed: true, signups: before + 1 })
    expect(await c.json('DELETE', '/api/feed/activities/act_1/signup')).toEqual({ signed: false, signups: before })
  })

  it('近况：阅读数递增，点赞可切换', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    const a = await c.json('GET', '/api/news/news_1')
    const b = await c.json('GET', '/api/news/news_1')
    expect(b.views).toBe(a.views + 1)
    expect(a.body[0].type).toBe('p')
    expect(await c.json('POST', '/api/news/news_1/like')).toEqual({ liked: true, likes: 43 })
    expect(await c.json('POST', '/api/news/news_1/like')).toEqual({ liked: false, likes: 42 })
  })

  it('管理员发布的活动和近况出现在列表里', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await admin.post('/api/feed/activities', { title: '新年堆肥课', date: '2027-01-02', place: '喜洲主站', timeText: '上午', description: '' })
    expect((await t.client().json('GET', '/api/feed/activities')).items.some((a: any) => a.title === '新年堆肥课')).toBe(true)
    const { id } = await admin.json('POST', '/api/news', { title: '十二月小结', tag: '月度近况', summary: '摘要', body: [{ type: 'p', text: '正文' }] })
    expect((await t.client().json('GET', '/api/news')).items[0].id).toBe(id)
    expect((await admin.post('/api/news', { title: 'x', tag: '不存在的标签', body: [{ type: 'p', text: 'x' }] })).status).toBe(400)
  })
})

describe('任务', () => {
  it('先审后发：待审的任务不出现在列表里', async () => {
    const t = setup()
    const c = await t.as('m_xiaoman')
    const { id, status } = await c.json('POST', '/api/tasks', task())
    expect(status).toBe('pending')
    expect((await t.client().json('GET', '/api/tasks')).items.some((x: any) => x.id === id)).toBe(false)
    expect((await t.client().get(`/api/tasks/${id}`)).status).toBe(404)
    expect((await c.get(`/api/tasks/${id}`)).status).toBe(200) // 发布人自己能看
    expect((await (await t.as('m_daliu')).post(`/api/tasks/${id}/claim`)).status).toBe(404)
    const admin = await t.as('m_admin')
    expect((await admin.json('GET', '/api/admin/review')).tasks.map((x: any) => x.id)).toEqual([id])
    expect((await admin.post(`/api/admin/tasks/${id}/review`, { action: 'approve' })).status).toBe(200)
    expect((await t.client().json('GET', '/api/tasks')).items[0]).toMatchObject({ id, rewardText: '肥力 +3', need: 1, got: 0 })
    expect((await admin.post(`/api/admin/tasks/${id}/review`, { action: 'approve' })).status).toBe(404) // 已经审过
  })

  it('回报只能是肥力或伙伴权益', async () => {
    const t = setup()
    const c = await t.as('m_xiaoman')
    expect((await c.post('/api/tasks', task({ reward: 'cash' }))).status).toBe(400)
    expect((await c.post('/api/tasks', task({ reward: 'f100' }))).status).toBe(400)
  })

  it('只能以自己主理的商户身份发布', async () => {
    const t = setup()
    expect((await (await t.as('m_xiaoman')).post('/api/tasks', task({ asPartnerId: 'pt_coffee' }))).status).toBe(403)
    expect((await (await t.as('m_zhou')).post('/api/tasks', task({ asPartnerId: 'pt_coffee' }))).status).toBe(200)
  })

  it('领取：不能重复、不能超员、不能领自己的', async () => {
    const t = setup()
    // task_2 需要 4 人，已领 3 人
    expect((await (await t.as('m_zhou')).post('/api/tasks/task_2/claim')).status).toBe(400) // 发布人
    const dup = await (await t.as('m_xiaoman')).post('/api/tasks/task_2/claim')
    expect([dup.status, (await dup.json()).error]).toEqual([409, 'already_claimed'])
    expect(await (await t.as('m_daliu')).json('POST', '/api/tasks/task_2/claim')).toEqual({ claimed: true, got: 4 })
    const full = await (await t.as('m_xiaolin')).post('/api/tasks/task_2/claim')
    expect([full.status, (await full.json()).error]).toEqual([409, 'task_full'])
  })

  it('确认完成后肥力入账，重复确认不重复加分', async () => {
    const t = setup()
    const claimId = 'tc_task_2_1' // 小满领取了老周在喜洲主站发布的任务
    const xiaoman = await t.as('m_xiaoman')
    const before = (await xiaoman.json('GET', '/api/me/overview')).stats
    // 领取人自己、无关成员、别站主理人都不能确认
    expect((await xiaoman.post(`/api/task-claims/${claimId}/confirm`)).status).toBe(403)
    expect((await (await t.as('m_xiaolin')).post(`/api/task-claims/${claimId}/confirm`)).status).toBe(403)
    const zhou = await t.as('m_zhou')
    expect(await zhou.json('POST', `/api/task-claims/${claimId}/confirm`)).toEqual({ ok: true, fertility: 3 })
    expect((await zhou.post(`/api/task-claims/${claimId}/confirm`)).status).toBe(200)
    const after = (await xiaoman.json('GET', '/api/me/overview')).stats
    expect(after.fertility).toBe(before.fertility + 3)
    expect(after.labors).toBe(before.labors + 1)
  })

  it('领取后才能看到发布人的联系方式', async () => {
    const t = setup()
    const before = await (await t.as('m_xiaolin')).json('GET', '/api/tasks/task_2')
    expect(before.contact).toBeNull()
    const claimer = await (await t.as('m_xiaoman')).json('GET', '/api/tasks/task_2')
    expect(claimer.contact).toBe('13800006721')
  })
})

describe('各地活动', () => {
  it('成员发布后待审，通过后才出现；带定位时给出距离', async () => {
    const t = setup()
    const c = await t.as('m_xiaoman')
    const { id } = await c.json('POST', '/api/events', { title: '昆明阳台堆肥分享', city: '昆明', district: '五华区', lat: 25.04, lng: 102.71, date: '2026-12-21', timeText: '下午', description: '' })
    expect((await t.client().json('GET', '/api/events')).items.some((e: any) => e.id === id)).toBe(false)
    await (await t.as('m_admin')).post(`/api/admin/events/${id}/review`, { action: 'approve' })
    const near = await t.client().json('GET', '/api/events?lat=30.27&lng=120.08')
    expect(near.items.find((e: any) => e.id === id).km).toBeGreaterThan(1000)
    expect(near.items.find((e: any) => e.id === 'ev_1').km).toBeLessThan(5)
    expect(near.items.find((e: any) => e.id === 'ev_1')).toMatchObject({ organizerType: 'partner', organizerName: '示例·西溪小农场' })
    expect(near.cities).toContain('昆明')
    expect((await t.client().json('GET', '/api/events')).items[0].km).toBeNull()
  })
})

describe('问答', () => {
  it('回答的角色标签由服务端决定，专家可认可', async () => {
    const t = setup()
    const { id } = await (await t.as('m_xiaoman')).json('POST', '/api/questions', { title: '落叶要不要先剪碎？' })
    await (await t.as('m_zhou')).post(`/api/questions/${id}/answers`, { text: '剪碎腐熟更快。', roleLabel: 'expert' })
    await (await t.as('m_xiaolin')).post(`/api/questions/${id}/answers`, { text: '我一般直接放。' })
    let q = (await t.client().json('GET', '/api/questions')).items.find((x: any) => x.id === id)
    expect(q.answers.map((a: any) => a.roleLabel)).toEqual(['host', 'member'])
    const zhouBefore = (await (await t.as('m_zhou')).json('GET', '/api/me/overview')).stats.fertility
    await (await t.as('m_chen')).post(`/api/answers/${q.answers[0].id}/endorse`, { endorsed: true })
    q = (await t.client().json('GET', '/api/questions')).items.find((x: any) => x.id === id)
    expect(q.answers[0].endorsed).toBe(true)
    const zhou = await (await t.as('m_zhou')).json('GET', '/api/me/overview')
    expect(zhou.stats.fertility).toBe(zhouBefore) // 认可只记事，不加分
    expect(zhou.records.some((r: any) => r.text === '回答获专家认可')).toBe(true)
    expect((await (await t.as('m_xiaoman')).post('/api/questions', { title: '' })).status).toBe(400)
  })
})

describe('申请加入', () => {
  it('联系方式用登录账号的手机号', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    expect((await zhou.post('/api/applications', { identity: 'partner', nickname: '老周', area: '喜洲', note: '' })).status).toBe(200)
    const review = await (await t.as('m_admin')).json('GET', '/api/admin/review')
    expect(review.applications.at(-1)).toMatchObject({ identity: 'partner', nickname: '老周', phone: '138 **** 6721' })
  })

  it('账号没有手机号时必须补填，并写回账号', async () => {
    const t = setup()
    const c = t.client()
    await c.login()
    expect((await c.post('/api/applications', { identity: 'member', nickname: '小新', area: '下关' })).status).toBe(400)
    expect((await c.post('/api/applications', { identity: 'member', nickname: '小新', area: '下关', phone: '123' })).status).toBe(400)
    expect((await c.post('/api/applications', { identity: 'member', nickname: '小新', area: '下关', phone: '13912345678' })).status).toBe(200)
    expect((await c.json('GET', '/api/me')).user.phone).toBe('139 **** 5678')
    expect((await c.post('/api/applications', { identity: 'ceo', nickname: '小新', area: '下关' })).status).toBe(400)
  })

  it('管理员标记已处理后从审核台消失', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    await admin.post('/api/admin/applications/ja2/handle')
    expect((await admin.json('GET', '/api/admin/review')).applications).toEqual([])
    expect((await admin.json('GET', '/api/workbench/admin')).kpi.applications).toBe(0)
  })

  it('处理堆肥站申请时把站交给申请人：申请人成为主理人并能编辑田垄，原主理人和管理员不能', async () => {
    const t = setup()
    const admin = await t.as('m_admin')
    const man = await t.as('m_xiaoman')
    const { id } = await (await man.post('/api/applications', { identity: 'station', nickname: '小满', area: '古城', phone: '13912345678' })).json()
    const review = await admin.json('GET', '/api/admin/review')
    expect(review.places.some((p: any) => p.id === 'st_xizhou' && p.type === 'station')).toBe(true)
    expect((await admin.post(`/api/admin/applications/${id}/handle`, { stationId: 'pt_coffee' })).status).toBe(400) // 堆肥站申请不能接手商户
    expect((await admin.post('/api/admin/applications/ja2/handle', { stationId: 'st_xizhou' })).status).toBe(400) // 成员申请不能接手站
    expect((await admin.post(`/api/admin/applications/${id}/handle`, { stationId: 'st_none' })).status).toBe(404)
    expect((await admin.post(`/api/admin/applications/${id}/handle`, { stationId: 'st_xizhou' })).status).toBe(200)
    expect((await man.json('GET', '/api/me')).user.role).toBe('host')
    expect((await man.json('GET', '/api/stations/st_xizhou')).canEditPlots).toBe(true)
    const plots = Array.from({ length: 16 }, (_, i) => ({ row: Math.floor(i / 4), col: i % 4, rowSpan: 1, colSpan: 1, crop: '白菜' }))
    expect((await man.put('/api/stations/st_xizhou/plots', { plots })).status).toBe(200)
    expect((await (await t.as('m_zhou')).put('/api/stations/st_xizhou/plots', { plots })).status).toBe(403)
    expect((await admin.post(`/api/admin/applications/${id}/handle`, { stationId: 'st_gucheng' })).status).toBe(409) // 已处理过
  })
})

describe('工作台', () => {
  it('主理人工作台只显示本站的待办', async () => {
    const t = setup()
    const w = await (await t.as('m_zhou')).json('GET', '/api/workbench/host')
    expect(w.station.id).toBe('st_xizhou')
    expect(w.stations.map((s: any) => s.id).sort()).toEqual(['st_caicun', 'st_xizhou'])
    expect(w.kpi).toMatchObject({ fertility: 33, members: 3 })
    expect(w.records).toHaveLength(1)
    expect(w.records[0]).toMatchObject({ text: '家用桶×1', time: '11-28 09:12' })
    expect(w.claims.map((c: any) => c.taskTitle)).toEqual(['周末翻堆帮手', '周末翻堆帮手', '周末翻堆帮手'])
    // 指定别人的站会退回到自己的站
    expect((await (await t.as('m_zhou')).json('GET', '/api/workbench/host?stationId=st_gucheng')).station.id).toBe('st_xizhou')
  })

  it('检测：主理人申请，专家录入，写入轮次时间线', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    expect((await zhou.post('/api/test-requests', { roundId: 'r_gc_1' })).status).toBe(403) // 不是自己的站
    expect((await zhou.post('/api/test-requests', { roundId: 'r_xz_2' })).status).toBe(409) // 已有待检测
    const { id } = await zhou.json('POST', '/api/test-requests', { roundId: 'r_xz_1' })
    const chen = await t.as('m_chen')
    expect((await chen.json('GET', '/api/workbench/expert')).kpi.tests).toBe(2)
    expect((await zhou.post(`/api/test-requests/${id}/result`, { maturity: '已腐熟', pass: true })).status).toBe(403)
    expect((await chen.post(`/api/test-requests/${id}/result`, { temperature: '36°C', moisture: '适中', maturity: '已腐熟', pass: true })).status).toBe(200)
    expect((await chen.post(`/api/test-requests/${id}/result`, { maturity: '已腐熟', pass: true })).status).toBe(409)
    const station = await t.client().json('GET', '/api/stations/st_xizhou')
    expect(station.round.events.at(-1)).toMatchObject({ type: '检测', text: '温度 36°C · 湿度适中 · 已腐熟', pass: true })
    expect((await chen.json('GET', '/api/me/overview')).badges.find((b: any) => b.id === 'b_tester').earned).toBe(true)
  })

  it('留言先审后发；主理人只能审本站的', async () => {
    const t = setup()
    const { id } = await (await t.as('m_xiaoman')).json('POST', '/api/comments', { stationId: 'st_gucheng', text: '南门站真方便' })
    expect((await (await t.as('m_zhou')).post(`/api/comments/${id}/moderate`, { action: 'approve' })).status).toBe(403)
    expect((await (await t.as('m_xiaoman')).post(`/api/comments/${id}/moderate`, { action: 'approve' })).status).toBe(403)
    const admin = await t.as('m_admin')
    expect((await admin.json('GET', '/api/workbench/admin')).kpi.comments).toBe(2)
    expect((await admin.post(`/api/comments/${id}/moderate`, { action: 'approve' })).status).toBe(200)
    expect((await (await t.as('m_zhou')).post('/api/comments/c_2/moderate', { action: 'reject' })).status).toBe(200) // 喜洲主站的留言
    expect((await admin.json('GET', '/api/workbench/admin')).kpi.comments).toBe(0)
  })

  it('专家和管理员工作台的数字', async () => {
    const t = setup()
    const e = await (await t.as('m_chen')).json('GET', '/api/workbench/expert')
    expect(e.kpi).toMatchObject({ tests: 1, unanswered: 1, cards: 17 })
    expect(e.tests[0]).toMatchObject({ stationName: '示例·喜洲主站', roundTitle: '第2轮' })
    expect(e.questions[0].title).toBe('蚯蚓箱可以放柑橘皮吗？')
    const a = await (await t.as('m_admin')).json('GET', '/api/workbench/admin')
    expect(a.kpi).toMatchObject({ applications: 1, comments: 1, unanswered: 1, profiles: 1 })
    expect(a.comments[0]).toMatchObject({ text: '我投的那桶也在这一轮里', stationName: '喜洲主站' })
  })
})

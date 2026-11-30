import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { fertilityLedger, records, stationProfiles, users } from '../src/db/schema.js'
import { setup } from './helpers.js'

const record = (stationId = 'st_gucheng', extra: Record<string, unknown> = {}) => ({ stationId, containerKey: 'bucket', count: 1, photos: [], ...extra })

describe('种子数据与设计稿一致', () => {
  it('站点肥力和个人排行', async () => {
    const t = setup()
    const map = await t.client().json('GET', '/api/map')
    const fert = Object.fromEntries(map.items.map((i: any) => [i.id, i.fertility]))
    expect(fert).toMatchObject({ st_xizhou: 33, st_gucheng: 16, st_yinqiao: 7, st_caicun: 0 })
    const rank = await t.client().json('GET', '/api/rank')
    expect(rank.person.map((r: any) => [r.user.name, r.fertility])).toEqual([
      ['示例·老周', 15],
      ['示例·小满', 12],
      ['示例·陈姐', 10],
      ['一位邻居', 8], // 阿杨：仅本站成员可见
      ['示例·小林', 5],
      ['示例·娜娜', 2],
    ])
    expect(rank.partner.slice(0, 3).map((r: any) => [r.name, r.fertility])).toEqual([
      ['示例·山丘咖啡', 12],
      ['示例·苍山面馆', 9],
      ['示例·喜林苑厨房', 6],
    ])
  })
})

describe('记一笔', () => {
  it('未登录不能记', async () => {
    const t = setup()
    expect((await t.client().post('/api/records', record())).status).toBe(401)
  })

  it('每次 +1 肥力，标准桶只做统计', async () => {
    const t = setup()
    const c = await t.as('m_xiaolin')
    const before = (await c.json('GET', '/api/me/overview')).stats
    const res = await c.json('POST', '/api/records', record('st_gucheng', { containerKey: 'basket', count: 3 }))
    expect(res).toMatchObject({ fertility: 1, stdBuckets: 6 })
    const after = (await c.json('GET', '/api/me/overview')).stats
    expect(after.fertility).toBe(before.fertility + 1)
    expect(after.deliveries).toBe(before.deliveries + 1)
    expect((await c.json('POST', '/api/records', record('st_xizhou', { containerKey: 'small', count: 1 }))).stdBuckets).toBe(0.5)
  })

  it('同一人同一站同一天只计一次', async () => {
    const t = setup()
    const c = await t.as('m_xiaolin')
    expect((await c.post('/api/records', record())).status).toBe(200)
    const again = await c.post('/api/records', record())
    expect(again.status).toBe(409)
    expect((await again.json()).error).toBe('already_recorded')
    // 换一个站可以
    expect((await c.post('/api/records', record('st_xizhou'))).status).toBe(200)
    // 另一个人同一站可以
    expect((await (await t.as('m_nana')).post('/api/records', record())).status).toBe(200)
    // 北京时间第二天可以
    t.setNow('2026-11-29T16:30:00Z') // 北京时间 11-30 00:30
    expect((await c.post('/api/records', record())).status).toBe(200)
  })

  it('并发提交只有一条成功、只加一次分', async () => {
    const t = setup()
    const c = await t.as('m_xiaolin')
    const before = (await c.json('GET', '/api/me/overview')).stats.fertility
    const results = await Promise.all(Array.from({ length: 8 }, () => c.post('/api/records', record())))
    expect(results.filter((r) => r.status === 200).length).toBe(1)
    expect(results.filter((r) => r.status === 409).length).toBe(7)
    expect((await c.json('GET', '/api/me/overview')).stats.fertility).toBe(before + 1)
  })

  it('参数校验：站点、容器、个数、照片', async () => {
    const t = setup()
    const c = await t.as('m_xiaolin')
    expect((await c.post('/api/records', record('pt_coffee'))).status).toBe(400) // 商户不是堆肥站
    expect((await c.post('/api/records', record('nope'))).status).toBe(400)
    expect((await c.post('/api/records', record('st_gucheng', { count: 0 }))).status).toBe(400)
    expect((await c.post('/api/records', record('st_gucheng', { containerKey: 'truck' }))).status).toBe(400)
    expect((await c.post('/api/records', record('st_gucheng', { photos: ['https://evil.example/a.jpg'] }))).status).toBe(400)
    const four = Array.from({ length: 4 }, (_, i) => `/uploads/a${i}.jpg`)
    expect((await c.post('/api/records', record('st_gucheng', { photos: four }))).status).toBe(400)
  })

  it('第一次投递的站成为常驻站，之后不变', async () => {
    const t = setup()
    const c = t.client()
    await c.login()
    expect((await c.json('GET', '/api/me')).user.stationId).toBeNull()
    await c.post('/api/records', record('st_yinqiao'))
    await c.post('/api/records', record('st_gucheng'))
    expect((await c.json('GET', '/api/me')).user.stationId).toBe('st_yinqiao')
    const map = await c.json('GET', '/api/map')
    expect(map.items.find((i: any) => i.id === 'st_yinqiao').fertility).toBe(7 + 2)
  })

  it('按定位给出最近的站', async () => {
    const t = setup()
    const near = await t.client().json('GET', '/api/records/options?lat=25.69&lng=100.16')
    expect(near.stations[0].id).toBe('st_gucheng')
    expect(near.stations[0].km).toBeLessThan(1)
    expect(near.stations.every((s: any) => s.id.startsWith('st_'))).toBe(true)
    const none = await t.client().json('GET', '/api/records/options')
    expect(none.stations[0].km).toBeNull()
  })

  it('主理人只能确认本站的记录', async () => {
    const t = setup()
    const rec = t.db.select().from(records).where(eq(records.userId, 'm_xiaolin')).get()! // 银桥站，主理人是陈姐
    expect((await (await t.as('m_zhou')).post(`/api/records/${rec.id}/confirm`)).status).toBe(403)
    expect((await (await t.as('m_xiaoman')).post(`/api/records/${rec.id}/confirm`)).status).toBe(403)
    t.db.update(users).set({ role: 'host' }).where(eq(users.id, 'm_chen')).run()
    expect((await (await t.as('m_chen')).post(`/api/records/${rec.id}/confirm`)).status).toBe(200)
    expect((await (await t.as('m_admin')).post(`/api/records/${rec.id}/confirm`)).status).toBe(200)
  })
})

describe('上传', () => {
  const upload = async (c: any, t: any, type: string, bytes = 10) => {
    const form = new FormData()
    form.set('file', new File([new Uint8Array(bytes)], 'a.bin', { type }))
    return t.app.request('/api/uploads', { method: 'POST', body: form, headers: { Cookie: [...c.cookies].map(([k, v]: string[]) => `${k}=${v}`).join('; ') } })
  }
  it('只接受登录用户的图片，限制类型和大小', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    expect((await upload(t.client(), t, 'image/png')).status).toBe(401)
    expect((await upload(c, t, 'text/html')).status).toBe(400)
    expect((await upload(c, t, 'image/png', 5 * 1024 * 1024 + 1)).status).toBe(400)
    const ok = await upload(c, t, 'image/png')
    expect(ok.status).toBe(200)
    const { url } = await ok.json()
    expect(url).toMatch(/^\/uploads\/[A-Za-z0-9_-]+\.png$/)
    expect((await t.app.request(url)).status).toBe(200)
    expect((await t.app.request('/uploads/..%2F..%2Fapp.db')).status).toBe(404)
  })
})

describe('个人主页与可见性', () => {
  it('公开的任何人可看', async () => {
    const t = setup()
    const res = await t.client().json('GET', '/api/users/m_zhou')
    expect(res.user.name).toBe('示例·老周')
    expect(res.stats).toMatchObject({ fertility: 15, deliveries: 6, labors: 2, answers: 1 })
    expect(res.tier).toBe('扎根')
    expect(res.badges.find((b: any) => b.id === 'b_first').earned).toBe(true)
    expect(res.badges.find((b: any) => b.id === 'b_50').earned).toBe(false)
    expect(res.heatmap.length).toBeGreaterThan(0)
  })

  it('匿名的不可打开，名字显示为一位邻居', async () => {
    const t = setup()
    expect((await t.client().get('/api/users/m_daliu')).status).toBe(404)
    expect((await (await t.as('m_xiaoman')).get('/api/users/m_daliu')).status).toBe(404) // 同站也不行
    const qs = await t.client().json('GET', '/api/questions')
    const q = qs.items.find((x: any) => x.id === 'q3')
    expect(q.asker).toMatchObject({ id: null, name: '一位邻居' })
    // 本人和管理员可以
    expect((await (await t.as('m_daliu')).get('/api/users/m_daliu')).status).toBe(200)
    expect((await (await t.as('m_admin')).get('/api/users/m_daliu')).status).toBe(200)
  })

  it('仅本站可见的只对同站成员开放', async () => {
    const t = setup()
    expect((await t.client().get('/api/users/m_ayang')).status).toBe(404)
    expect((await (await t.as('m_xiaoman')).get('/api/users/m_ayang')).status).toBe(404) // 古城站成员
    expect((await (await t.as('m_zhou')).get('/api/users/m_ayang')).status).toBe(200) // 同在喜洲站
    const station = await t.client().json('GET', '/api/stations/st_xizhou')
    expect(station.contributors.some((u: any) => u.name === '示例·阿杨')).toBe(false)
    const asMate = await (await t.as('m_zhou')).json('GET', '/api/stations/st_xizhou')
    expect(asMate.contributors.some((u: any) => u.name === '示例·阿杨')).toBe(true)
  })

  it('可以修改自己的可见性', async () => {
    const t = setup()
    const c = await t.as('m_zhou')
    await c.patch('/api/me', { visibility: 'anonymous' })
    expect((await t.client().get('/api/users/m_zhou')).status).toBe(404)
    expect((await c.patch('/api/me', { visibility: 'everyone' })).status).toBe(400)
  })

  it('身份切换只在演示模式开放', async () => {
    const off = setup()
    expect((await (await off.as('m_xiaolin')).post('/api/demo/role', { role: 'admin' })).status).toBe(403)
    const on = setup({ DEMO_MODE: '1' })
    const c = await on.as('m_xiaolin')
    expect((await c.post('/api/demo/role', { role: 'admin' })).status).toBe(200)
    expect((await c.get('/api/admin/review')).status).toBe(200)
  })
})

describe('站点资料卡', () => {
  it('访客和普通成员不能编辑，主理人只能编辑本站', async () => {
    const t = setup()
    expect((await t.client().get('/api/profiles/st_xizhou')).status).toBe(401)
    expect((await (await t.as('m_xiaoman')).put('/api/profiles/st_xizhou', { oneLine: 'x' })).status).toBe(403)
    const zhou = await t.as('m_zhou')
    expect((await zhou.put('/api/profiles/st_xizhou', { oneLine: '新的一句话' })).status).toBe(200)
    expect((await zhou.put('/api/profiles/st_gucheng', { oneLine: '越权' })).status).toBe(403)
    expect((await zhou.json('GET', '/api/profiles')).items.map((i: any) => i.stationId).sort()).toEqual(['pt_coffee', 'st_caicun', 'st_xizhou'])
    expect((await (await t.as('m_admin')).json('GET', '/api/profiles')).items.length).toBeGreaterThanOrEqual(6)
  })

  it('只保存白名单字段', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    expect((await zhou.put('/api/profiles/st_xizhou', { status: 'published', oneLine: 'x' })).status).toBe(400)
    expect((await zhou.put('/api/profiles/st_xizhou', { published: {} })).status).toBe(400)
    expect((await zhou.put('/api/profiles/st_xizhou', { tags: ['不存在的标签'] })).status).toBe(400)
  })

  it('编辑已发布的资料卡时，前台继续显示上一次发布的版本', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    const before = (await t.client().json('GET', '/api/stations/st_xizhou')).profile.oneLine
    const saved = await zhou.json('PUT', '/api/profiles/st_xizhou', { oneLine: '改过的介绍' })
    expect(saved.status).toBe('draft')
    expect((await t.client().json('GET', '/api/stations/st_xizhou')).profile.oneLine).toBe(before)
    // 预览能看到草稿，但只有本站主理人和管理员可以
    expect((await zhou.json('GET', '/api/stations/st_xizhou?preview=1')).profile.oneLine).toBe('改过的介绍')
    expect((await (await t.as('m_xiaoman')).json('GET', '/api/stations/st_xizhou?preview=1')).profile.oneLine).toBe(before)
  })

  it('必填六项不完整不能提交', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    const p = await zhou.json('GET', '/api/profiles/st_caicun')
    expect(p.completeness).toBeLessThan(100)
    const res = await zhou.post('/api/profiles/st_caicun/submit')
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('incomplete')
  })

  it('草稿 → 提交 → 退回 → 再提交 → 通过发布', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    const admin = await t.as('m_admin')
    await zhou.put('/api/profiles/st_xizhou', { oneLine: '第二版介绍', name: '示例·喜洲主站（新）' })
    expect((await zhou.json('POST', '/api/profiles/st_xizhou/submit')).status).toBe('pending')
    expect((await zhou.post('/api/profiles/st_xizhou/submit')).status).toBe(409)
    // 只有管理员能审
    expect((await zhou.post('/api/admin/profiles/st_xizhou/review', { action: 'approve' })).status).toBe(403)
    expect((await admin.post('/api/admin/profiles/st_xizhou/review', { action: 'reject', comment: '封面换一张' })).status).toBe(200)
    const back = await zhou.json('GET', '/api/profiles/st_xizhou')
    expect(back).toMatchObject({ status: 'draft', reviewComment: '封面换一张' })
    expect((await admin.post('/api/admin/profiles/st_xizhou/review', { action: 'approve' })).status).toBe(409) // 不在待审状态
    await zhou.post('/api/profiles/st_xizhou/submit')
    expect((await admin.post('/api/admin/profiles/st_xizhou/review', { action: 'approve' })).status).toBe(200)
    const pub = await t.client().json('GET', '/api/stations/st_xizhou')
    expect(pub.profile.oneLine).toBe('第二版介绍')
    expect(pub.name).toBe('示例·喜洲主站（新）')
    expect(t.db.select().from(stationProfiles).where(eq(stationProfiles.stationId, 'st_xizhou')).get()!.status).toBe('published')
  })

  it('审核台显示待审资料卡的完整度和缺失项', async () => {
    const t = setup()
    const review = await (await t.as('m_admin')).json('GET', '/api/admin/review')
    expect(review.profiles).toEqual([{ stationId: 'st_yinqiao', name: '示例·银桥站', completeness: 83, missing: ['缺封面图'] }])
    expect(review.applications[0]).toMatchObject({ nickname: '示例·小罗', phone: '138 **** 6721', time: '11-28 20:14' })
  })

  it('没有公开地址时前台不返回地址', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    const admin = await t.as('m_admin')
    await zhou.put('/api/profiles/st_xizhou', { address: '示例巷 1 号', showAddress: false, contact: '13800000000', showContact: false })
    await zhou.post('/api/profiles/st_xizhou/submit')
    await admin.post('/api/admin/profiles/st_xizhou/review', { action: 'approve' })
    const pub = await t.client().json('GET', '/api/stations/st_xizhou')
    expect(pub.profile.address).toBe('')
    expect(pub.profile.contact).toBe('')
  })
})

describe('兑换所得肥力单列', () => {
  it('不进荣誉榜、站点肥力、热力图，但计入个人肥力', async () => {
    const t = setup()
    t.db.insert(fertilityLedger).values({ id: 'x', userId: 'm_nana', amount: 500, source: 'exchange', refId: 'o1', text: '稻米兑换 10 稻米', date: '2026-11-29', createdAt: t.deps.now() }).run()
    const rank = await t.client().json('GET', '/api/rank')
    expect(rank.person.find((r: any) => r.user.name === '示例·娜娜').fertility).toBe(2)
    const map = await t.client().json('GET', '/api/map')
    expect(map.items.find((i: any) => i.id === 'st_yinqiao').fertility).toBe(7)
    const me = await (await t.as('m_nana')).json('GET', '/api/me/overview')
    expect(me.stats.fertility).toBe(502)
    expect(me.tier).toBe('萌芽')
    expect(me.heatmap.find((h: any) => h.date === '2026-11-29')).toBeUndefined()
    expect(me.records[0]).toMatchObject({ source: 'exchange', amount: 500 })
  })
})

describe('当季种植田垄', () => {
  const cells = (crop = '') => Array.from({ length: 16 }, (_, i) => ({ row: Math.floor(i / 4), col: i % 4, rowSpan: 1, colSpan: 1, crop }))

  it('没编辑过的站是 16 个空格子；访客只读', async () => {
    const t = setup()
    const s = await t.client().json('GET', '/api/stations/st_gucheng')
    expect(s.plots).toHaveLength(16)
    expect(s.canEditPlots).toBe(false)
    expect((await t.client().put('/api/stations/st_gucheng/plots', { plots: cells() })).status).toBe(401)
  })

  it('只有本站主理人能编辑，管理员也不能', async () => {
    const t = setup()
    expect((await (await t.as('m_xiaoman')).put('/api/stations/st_xizhou/plots', { plots: cells() })).status).toBe(403)
    expect((await (await t.as('m_zhou')).put('/api/stations/st_gucheng/plots', { plots: cells() })).status).toBe(403) // 别人的站
    expect((await (await t.as('m_zhou')).json('GET', '/api/stations/st_xizhou')).canEditPlots).toBe(true)
    expect((await (await t.as('m_xiaoman')).json('GET', '/api/stations/st_xizhou')).canEditPlots).toBe(false)
    expect((await (await t.as('m_zhou')).put('/api/stations/st_xizhou/plots', { plots: cells('土豆') })).status).toBe(200)
    const admin = await t.as('m_admin')
    expect((await admin.put('/api/stations/st_gucheng/plots', { plots: cells() })).status).toBe(403)
    expect((await admin.json('GET', '/api/stations/st_gucheng')).canEditPlots).toBe(false)
    expect((await admin.put('/api/stations/pt_coffee/plots', { plots: cells() })).status).toBe(404) // 商户没有田垄
  })

  it('合并后的格子能保存并读回', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    const merged = [{ row: 0, col: 0, rowSpan: 2, colSpan: 4, crop: '玉米' }, { row: 2, col: 0, rowSpan: 2, colSpan: 2, crop: '' }, { row: 2, col: 2, rowSpan: 1, colSpan: 2, crop: ' 生菜 ' }, { row: 3, col: 2, rowSpan: 1, colSpan: 1, crop: '葱' }, { row: 3, col: 3, rowSpan: 1, colSpan: 1, crop: '' }]
    expect((await zhou.put('/api/stations/st_xizhou/plots', { plots: merged })).status).toBe(200)
    const s = await t.client().json('GET', '/api/stations/st_xizhou')
    expect(s.plots).toHaveLength(5)
    expect(s.plots[0]).toEqual({ row: 0, col: 0, rowSpan: 2, colSpan: 4, crop: '玉米' })
    expect(s.plots.find((p: any) => p.row === 2 && p.col === 2).crop).toBe('生菜')
  })

  it('格子必须正好铺满 4×4：重叠、留空、越界都拒绝', async () => {
    const t = setup()
    const zhou = await t.as('m_zhou')
    const put = (plots: unknown) => zhou.put('/api/stations/st_xizhou/plots', { plots })
    expect((await put(cells().slice(0, 15))).status).toBe(400) // 留空
    expect((await put([...cells().slice(0, 15), { row: 0, col: 0, rowSpan: 1, colSpan: 1, crop: '' }])).status).toBe(400) // 重叠
    expect((await put([{ row: 0, col: 0, rowSpan: 4, colSpan: 5, crop: '' }])).status).toBe(400) // 越界
    expect((await put([{ row: 3, col: 3, rowSpan: 2, colSpan: 2, crop: '' }])).status).toBe(400)
    expect((await put([{ row: 0, col: 0, rowSpan: 4, colSpan: 4, crop: '字'.repeat(13) }])).status).toBe(400)
    expect((await put([{ row: 0, col: 0, rowSpan: 4, colSpan: 4, crop: '一整块' }])).status).toBe(200)
  })
})

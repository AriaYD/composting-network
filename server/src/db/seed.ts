import { eq } from 'drizzle-orm'
import fs from 'node:fs'
import path from 'node:path'
import type { Deps } from '../context.js'
import { CONTAINERS } from '../lib/constants.js'
import { KNOWLEDGE_SEED } from '../lib/knowledge.js'
import { bjDayStart } from '../lib/util.js'
import { draftSnapshot } from '../services/profiles.js'
import * as t from './schema.js'

/**
 * 示例数据。站点、成员、资料卡、问答来自旧小程序的 seed/*.json（去掉了坑和段），
 * 动态、社区活动、任务、科普卡按设计稿里的示例数据补齐。
 */
export function seed(deps: Deps) {
  const { db, env } = deps
  const read = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(env.root, 'seed', `${name}.json`), 'utf8'))
  const at = (date: string, hm = '10:00') => bjDayStart(date) + Number(hm.slice(0, 2)) * 3600_000 + Number(hm.slice(3)) * 60_000
  const JOINED = at('2026-08-15')

  db.transaction((tx) => {
    // ── 成员 ──
    type OldMember = { _id: string; nickname: string; role: (typeof t.users)['$inferInsert']['role']; visibility: 'public' | 'station' | 'anonymous'; deliveries: number }
    const home: Record<string, string> = { m_zhou: 'st_xizhou', m_chen: 'st_xizhou', m_ayang: 'st_xizhou', m_xiaoman: 'st_gucheng', m_daliu: 'st_gucheng', m_xiaolin: 'st_yinqiao', m_nana: 'st_yinqiao' }
    const members = read<OldMember[]>('members')
    for (const m of members) {
      tx.insert(t.users)
        .values({
          id: m._id,
          nickname: m._id === 'm_admin' ? '示例·阿木' : m.nickname,
          role: m.role,
          title: m._id === 'm_chen' ? '堆肥医生' : '',
          visibility: m.visibility,
          stationId: home[m._id] ?? null,
          phone: m._id === 'm_zhou' ? '13800006721' : null,
          nfcBound: m._id === 'm_zhou',
          createdAt: JOINED,
        })
        .run()
    }
    for (const [id, nickname] of [['u_aqing', '示例·阿青'], ['u_laoma', '示例·老马'], ['u_xiaobei', '示例·小北'], ['u_xiaoluo', '示例·小罗']]) {
      tx.insert(t.users).values({ id, nickname, createdAt: JOINED }).run()
    }

    // ── 堆肥站与伙伴商户 ──
    type OldPlace = { _id: string; name: string; type: 'station' | 'partner'; status: 'running' | 'preparing'; area: string; lat: number; lng: number; hostId: string }
    const places = [...read<OldPlace[]>('stations'), ...read<OldPlace[]>('partners')]
    const extra: Record<string, Partial<(typeof t.stations)['$inferInsert']>> = {
      pt_coffee: {
        category: '咖啡馆',
        consignSlots: 1,
        linkedStationId: 'st_gucheng',
        benefits: ['每日咖啡渣送到古城南门站，按家用桶×2 折算', '店内设寄卖位，代售站点种出的菜', '社区成员享伙伴价'],
      },
      pt_carpenter: { category: '手作', linkedStationId: 'st_xizhou', benefits: ['原木木屑供应给各站做覆盖料'] },
    }
    places.forEach((p, i) => {
      tx.insert(t.stations)
        .values({ id: p._id, type: p.type, name: p.name, area: p.area, status: p.status, lat: p.lat, lng: p.lng, hostId: p.hostId, createdAt: JOINED + i, ...extra[p._id] })
        .run()
    })
    const more: (typeof t.stations)['$inferInsert'][] = [
      { id: 'pt_noodle', type: 'partner', name: '示例·苍山面馆', area: '下关', status: 'running', lat: 25.598, lng: 100.229, category: '餐馆', linkedStationId: 'st_gucheng', benefits: ['每周两次把菜叶果皮送到古城南门站'], createdAt: JOINED + 10 },
      { id: 'pt_linden', type: 'partner', name: '示例·喜林苑厨房', area: '喜洲镇', status: 'running', lat: 25.846, lng: 100.134, category: '民宿', linkedStationId: 'st_xizhou', benefits: ['厨房厨余每日送到喜洲主站'], createdAt: JOINED + 11 },
      // 大理以外发起活动的伙伴，不上本地地图
      { id: 'pt_xixi', type: 'partner', name: '示例·西溪小农场', area: '杭州', status: 'paused', lat: 30.266, lng: 120.07, category: '农场', createdAt: JOINED + 12 },
      { id: 'pt_yulin', type: 'partner', name: '示例·玉林咖啡', area: '成都', status: 'paused', lat: 30.63, lng: 104.06, category: '咖啡馆', createdAt: JOINED + 13 },
      { id: 'pt_panyu', type: 'partner', name: '示例·番禺农场', area: '广州', status: 'paused', lat: 22.94, lng: 113.38, category: '农场', createdAt: JOINED + 14 },
    ]
    for (const p of more) tx.insert(t.stations).values(p).run()

    // ── 投递记录与肥力流水 ──
    let n = 0
    const containerName = (key: string) => CONTAINERS.find((c) => c.key === key)!.name
    const deliver = (userId: string, stationId: string, date: string, opts: { container?: 'small' | 'bucket' | 'basket'; partnerId?: string; confirmed?: boolean; hm?: string } = {}) => {
      const id = `rec_${String(++n).padStart(3, '0')}`
      const containerKey = opts.container ?? 'bucket'
      const factor = CONTAINERS.find((c) => c.key === containerKey)!.factor
      const count = opts.partnerId ? 2 : 1
      const createdAt = at(date, opts.hm ?? '09:12')
      tx.insert(t.records)
        .values({ id, userId, stationId, partnerId: opts.partnerId ?? null, containerKey, count, stdBuckets: factor * count, date, createdAt, confirmedBy: opts.confirmed === false ? null : 'm_zhou', confirmedAt: opts.confirmed === false ? null : createdAt })
        .run()
      if (!opts.partnerId) {
        tx.insert(t.fertilityLedger)
          .values({ id: `l_delivery_${id}`, userId, amount: 1, source: 'delivery', refId: id, stationId, text: `投递 ${containerName(containerKey)}×${count}`, date, createdAt })
          .run()
      }
    }
    // 每人在常驻站的投递，从 9 月中旬起每隔几天一次
    const day = (i: number, step: number) => new Date(Date.parse('2026-09-14T00:00:00Z') + i * step * 86400000).toISOString().slice(0, 10)
    for (const m of members) {
      const station = home[m._id]
      if (!station) continue
      const count = m._id === 'm_xiaoman' ? m.deliveries - 1 : m.deliveries
      for (let i = 0; i < count; i++) deliver(m._id, station, day(i, m.deliveries > 8 ? 6 : 9), { container: i % 5 === 4 ? 'basket' : 'bucket' })
    }
    // 设计稿里主理人待确认的一笔，以及节气当天（小雪）的一笔
    deliver('m_xiaoman', 'st_xizhou', '2026-11-28', { confirmed: false })
    tx.update(t.records).set({ date: '2026-11-22', createdAt: at('2026-11-22', '09:12') }).where(eq(t.records.userId, 'm_nana')).run()
    tx.update(t.fertilityLedger).set({ date: '2026-11-22', createdAt: at('2026-11-22', '09:12') }).where(eq(t.fertilityLedger.userId, 'm_nana')).run()
    // 商户名下的投递单列统计，不产生个人肥力
    for (let i = 0; i < 6; i++) deliver('m_zhou', 'st_gucheng', day(i, 11), { partnerId: 'pt_coffee', hm: '18:00' })
    for (let i = 0; i < 9; i++) deliver('m_chen', 'st_gucheng', day(i, 7), { partnerId: 'pt_noodle', container: 'small', hm: '15:00' })
    for (let i = 0; i < 3; i++) deliver('m_zhou', 'st_xizhou', day(i, 20), { partnerId: 'pt_linden', hm: '20:00' })

    const ledger = (userId: string, amount: number, source: 'task' | 'honor', refId: string, text: string, date: string, stationId: string | null = null) =>
      tx.insert(t.fertilityLedger).values({ id: `l_${source}_${refId}`, userId, amount, source, refId, stationId, text, date, createdAt: at(date, '17:00') }).run()
    ledger('m_daliu', 1, 'honor', 'seed_daliu', '专家认可', '2026-11-10')
    ledger('m_nana', 1, 'honor', 'seed_nana', '节气参与 · 小雪', '2026-11-22', 'st_yinqiao')

    // ── 轮次 ──
    const roundRows: [string, string, number, string, 'filling' | 'fermenting' | 'harvesting', string][] = [
      ['r_xz_1', 'st_xizhou', 1, '第1轮 · 土豆轮', 'harvesting', '2026-09-06'],
      ['r_xz_2', 'st_xizhou', 2, '第2轮', 'fermenting', '2026-10-19'],
      ['r_xz_3', 'st_xizhou', 3, '第3轮', 'filling', '2026-11-11'],
      ['r_gc_1', 'st_gucheng', 1, '第1轮', 'filling', '2026-10-28'],
    ]
    for (const [id, stationId, no, title, status, date] of roundRows) tx.insert(t.rounds).values({ id, stationId, no, title, status, createdAt: at(date) }).run()
    const events: [string, string, string, string, boolean | null][] = [
      ['r_xz_1', '开轮', '2026-09-06', '开轮，开始接收厨余', null],
      ['r_xz_1', '翻堆', '2026-10-04', '翻堆一次，温度回升', null],
      ['r_xz_1', '检测', '2026-10-26', '温度 38°C · 湿度适中 · 已腐熟', true],
      ['r_xz_1', '去向', '2026-11-02', '取用约 6 大筐，去主站旁菜地种土豆', null],
      ['r_xz_2', '开轮', '2026-10-19', '开轮', null],
      ['r_xz_2', '检测', '2026-11-03', '温度 55°C · 湿度适中 · 升温期正常', true],
      ['r_xz_3', '开轮', '2026-11-11', '开新一轮', null],
      ['r_gc_1', '开轮', '2026-10-28', '开轮', null],
    ]
    events.forEach(([roundId, type, date, text, pass], i) => tx.insert(t.roundEvents).values({ id: `re_${i + 1}`, roundId, type, date, text, pass }).run())
    tx.insert(t.testRequests).values({ id: 'tr_seed_1', roundId: 'r_xz_2', stationId: 'st_xizhou', requestedBy: 'm_zhou', createdAt: at('2026-11-27') }).run()

    // ── 资料卡 ──
    type OldProfile = { stationId: string; name: string; area: string; status: string; oneLine: string; intro: string; tags: string[]; address: string; showAddress: boolean; guide: string[]; warning: string; openHours: string; extraReject: string }
    const profiles = new Map<string, OldProfile>()
    for (const p of read<OldProfile[]>('station_profiles')) if (!profiles.has(p.stationId)) profiles.set(p.stationId, p)
    type OldImage = { _id: string; stationId: string; type: string; caption: string; sort: number }
    for (const img of read<OldImage[]>('station_profile_images')) {
      tx.insert(t.stationImages).values({ id: img._id, stationId: img.stationId, caption: img.type === 'cover' ? img.caption.replace('封面占位：', '封面：') : img.caption.replace(/^\S+?占位：/, ''), isCover: img.type === 'cover', sort: img.sort }).run()
    }
    tx.insert(t.stationImages).values({ id: 'img_gc', stationId: 'st_gucheng', caption: '封面：南门站投递墙', isCover: true, sort: 0 }).run()
    for (const p of profiles.values()) {
      tx.insert(t.stationProfiles)
        .values({
          stationId: p.stationId,
          status: p.status === 'published' ? 'published' : 'draft',
          name: p.name,
          area: p.area,
          oneLine: p.oneLine,
          intro: p.intro,
          tags: p.tags,
          address: p.address,
          showAddress: p.showAddress,
          guide: p.guide,
          warning: p.warning,
          openHours: p.openHours,
          extraReject: p.extraReject,
        })
        .run()
    }
    // 设计稿：银桥站资料卡待审，完整度 83%，缺封面图
    tx.update(t.stationProfiles)
      .set({ status: 'pending', oneLine: '银桥镇口的小站，服务镇上居民。', guide: ['导航搜「银桥镇」', '镇口小卖部旁的院子'], openHours: '每天 09:00–18:00', submittedAt: at('2026-11-28', '18:30') })
      .where(eq(t.stationProfiles.stationId, 'st_yinqiao'))
      .run()
  })

  // 设计稿里喜洲主站这一轮的肥去了旁边菜地种土豆
  db.update(t.stations)
    .set({
      plots: [
        { row: 0, col: 0, rowSpan: 2, colSpan: 2, crop: '土豆' },
        { row: 0, col: 2, rowSpan: 1, colSpan: 2, crop: '青菜' },
        { row: 1, col: 2, rowSpan: 1, colSpan: 1, crop: '葱' },
        { row: 1, col: 3, rowSpan: 1, colSpan: 1, crop: '' },
        { row: 2, col: 0, rowSpan: 1, colSpan: 1, crop: '蚕豆' },
        { row: 2, col: 1, rowSpan: 1, colSpan: 1, crop: '蚕豆' },
        { row: 2, col: 2, rowSpan: 2, colSpan: 2, crop: '' },
        { row: 3, col: 0, rowSpan: 1, colSpan: 2, crop: '香菜' },
      ],
    })
    .where(eq(t.stations.id, 'st_xizhou'))
    .run()

  // 已发布的资料卡写入前台快照
  for (const prof of db.select().from(t.stationProfiles).where(eq(t.stationProfiles.status, 'published')).all()) {
    const station = db.select().from(t.stations).where(eq(t.stations.id, prof.stationId)).get()!
    db.update(t.stationProfiles).set({ published: draftSnapshot(deps, station, prof), reviewedAt: station.createdAt }).where(eq(t.stationProfiles.stationId, prof.stationId)).run()
  }

  db.transaction((tx) => {
    // ── 动态：活动与近况 ──
    const acts: [string, string, string, string, string, string[]][] = [
      ['2026-12-06', '冬季翻堆日', '示例·喜洲主站', '周六 09:00–11:30', '一起把堆体翻松、补干料，顺便测温做记录。', ['m_chen', 'm_ayang', 'm_xiaoman']],
      ['2026-12-13', '亲子开放日 · 认识蚯蚓', '示例·古城南门站', '周六 14:00', '看看厨余怎么变成土，现场做一个迷你蚯蚓瓶带回家。', ['m_xiaoman', 'm_daliu', 'm_nana', 'm_xiaolin']],
      ['2026-12-20', '覆盖料收集周 · 木屑落叶', '各站点', '12-20 至 12-26', '把落叶、干净木屑带到最近的站。', ['m_ayang', 'm_xiaolin']],
      ['2026-12-27', '收获日 · 土豆分享会', '示例·银桥站', '周六 10:00', '这一轮的肥种出了土豆，贡献者优先试吃。', ['m_chen', 'm_ayang', 'm_xiaoman', 'm_xiaolin', 'm_nana']],
    ]
    acts.forEach(([date, title, place, timeText, description, signups], i) => {
      const id = `act_${i + 1}`
      tx.insert(t.feedActivities).values({ id, title, place, date, timeText, description, createdBy: 'm_admin', createdAt: at('2026-11-20') + i }).run()
      for (const userId of signups) tx.insert(t.activitySignups).values({ activityId: id, userId, createdAt: at('2026-11-25') }).run()
    })
    const news: [string, string, string, string, number, string, t.NewsBlock[]][] = [
      ['11 月小结：三个站共接收 46 标准桶', '本月新增 18 位投递邻居，古城南门站首次超过主站，冬季覆盖料成了最大缺口。', '月度近况', '2026-11-28', 312, '图：南门站十一月投递墙', [
        { type: 'p', text: '这个月三个运行中的站一共接收了 46 标准桶厨余，比十月多了 11 桶。新增 18 位投递邻居，其中 7 位是跟着孩子学校的开放日来的。' },
        { type: 'p', text: '古城南门站第一次超过喜洲主站，成为投递次数最多的站点。主理人说，地图上加了搜索之后，很多游客也能直接找到站点。' },
        { type: 'img', url: '', caption: '喜洲主站的覆盖料角' },
        { type: 'p', text: '冬天最大的缺口是覆盖料。12 月 20 日起的「覆盖料收集周」，欢迎把落叶和干净木屑带到最近的站点。' },
      ]],
      ['才村站进入筹备：场地确定了', '村委借出一块闲置院落，下月开始搭建。', '站点进展', '2026-11-20', 205, '图：才村站院落现状', [{ type: 'p', text: '村委借出一块闲置院落，下月开始搭建。' }]],
      ['第一批肥下地：土豆试验田记录', '社区肥和普通土各种半垄，八周后对比根系与产量。', '图文记录', '2026-11-12', 486, '图：试验田对比', [{ type: 'p', text: '社区肥和普通土各种半垄，八周后对比根系与产量。' }]],
      ['欢迎杭州西溪小农场加入', '第一位大理以外的伙伴，每月办一次堆肥开放日。', '新伙伴', '2026-11-05', 178, '图：西溪小农场', [{ type: 'p', text: '第一位大理以外的伙伴，每月办一次堆肥开放日。' }]],
    ]
    news.forEach(([title, summary, tag, date, views, coverCaption, body], i) => {
      tx.insert(t.newsPosts).values({ id: `news_${i + 1}`, title, summary, tag, coverCaption, coverTone: i, body, authorId: 'm_admin', views, likesBase: i === 0 ? 42 : 0, createdAt: at(date) }).run()
    })

    // ── 社区：科普卡 ──
    let sort = 0
    for (const [category, cards] of Object.entries(KNOWLEDGE_SEED)) {
      for (const [title, meta] of cards) tx.insert(t.knowledgeCards).values({ id: `kc_${++sort}`, category: category as 'hot', title, meta, signedBy: 'm_chen', sort }).run()
    }

    // ── 社区：各地活动 ──
    const evs: [string, string, string, number, number, string, string, string | null][] = [
      ['西溪小农场 · 堆肥开放日', '杭州', '西湖区', 30.266, 120.07, '2026-12-06', 'm_admin', 'pt_xixi'],
      ['社区阳台酵素液肥工作坊', '杭州', '拱墅区', 30.319, 120.142, '2026-12-13', 'u_aqing', null],
      ['弄堂蚯蚓塔共建', '上海', '徐汇区', 31.188, 121.437, '2026-12-07', 'u_laoma', null],
      ['咖啡渣换菜苗', '成都', '玉林', 30.63, 104.06, '2026-12-14', 'm_admin', 'pt_yulin'],
      ['黑水虻箱参观日', '广州', '番禺区', 22.94, 113.38, '2026-12-20', 'm_admin', 'pt_panyu'],
      ['胡同厨余分类小课堂', '北京', '东城区', 39.93, 116.42, '2027-01-04', 'u_xiaobei', null],
    ]
    evs.forEach(([title, city, district, lat, lng, date, organizerId, partnerId], i) => {
      tx.insert(t.communityEvents)
        .values({ id: `ev_${i + 1}`, title, city, district, lat, lng, date, organizerId, organizerType: partnerId ? 'partner' : 'person', partnerId, status: 'approved', createdAt: at('2026-11-26') + i })
        .run()
    })

    // ── 社区：任务 ──
    type TaskSeed = { id: string; title: string; type: string; rewardText: string; fert: number; place: string; stationId: string | null; timeText: string; description: string; publisherId: string; partnerId: string | null; need: number; status: 'approved' | 'closed'; claims: [string, 'claimed' | 'confirmed'][]; date: string }
    const taskSeeds: TaskSeed[] = [
      { id: 'task_1', title: '每周三帮忙收咖啡渣', type: '厨余运送', rewardText: '伙伴价 8 折', fert: 0, place: '山丘咖啡 → 古城南门站', stationId: null, timeText: '每周三 18:00', description: '把两桶咖啡渣送到南门站，倒料盖木屑。', publisherId: 'm_zhou', partnerId: 'pt_coffee', need: 2, status: 'approved', claims: [['m_daliu', 'claimed']], date: '2026-11-24' },
      { id: 'task_2', title: '周末翻堆帮手', type: '翻堆帮手', rewardText: '肥力 +3', fert: 3, place: '', stationId: 'st_xizhou', timeText: '12-06 周六 09:00', description: '一起翻堆、测温，主理人现场带，自备手套。', publisherId: 'm_zhou', partnerId: null, need: 4, status: 'approved', claims: [['m_xiaoman', 'claimed'], ['m_nana', 'claimed'], ['m_ayang', 'claimed']], date: '2026-11-25' },
      { id: 'task_3', title: '覆盖料木屑搬运', type: '覆盖料收集', rewardText: '寄卖位 1 周', fert: 0, place: '阿杨木工房 → 才村站', stationId: null, timeText: '12-09 前', description: '6 袋木屑，需要有车的邻居帮忙运到才村站。', publisherId: 'm_ayang', partnerId: 'pt_carpenter', need: 1, status: 'approved', claims: [], date: '2026-11-26' },
      { id: 'task_4', title: '收获日试吃摊志愿者', type: '活动志愿', rewardText: '肥力 +2', fert: 2, place: '', stationId: 'st_yinqiao', timeText: '12-14 周日 下午', description: '帮忙摆摊、登记贡献者领取。', publisherId: 'm_xiaolin', partnerId: null, need: 5, status: 'approved', claims: [['m_zhou', 'claimed'], ['m_chen', 'claimed'], ['m_xiaoman', 'claimed'], ['m_ayang', 'claimed'], ['m_nana', 'claimed']], date: '2026-11-27' },
      // 已结束的公告任务，对应成员流水里的劳作记录
      { id: 'task_h1', title: '普通劳作：翻堆', type: '翻堆帮手', rewardText: '肥力 +3', fert: 3, place: '', stationId: 'st_xizhou', timeText: '11-05', description: '', publisherId: 'm_admin', partnerId: null, need: 2, status: 'closed', claims: [['m_zhou', 'confirmed'], ['m_chen', 'confirmed']], date: '2026-11-05' },
      { id: 'task_h2', title: '大活：搬运木屑', type: '覆盖料收集', rewardText: '肥力 +6', fert: 6, place: '', stationId: 'st_xizhou', timeText: '11-08', description: '', publisherId: 'm_admin', partnerId: null, need: 2, status: 'closed', claims: [['m_zhou', 'confirmed']], date: '2026-11-08' },
    ]
    for (const s of taskSeeds) {
      tx.insert(t.tasks)
        .values({ id: s.id, title: s.title, type: s.type, place: s.place, stationId: s.stationId, timeText: s.timeText, need: s.need, reward: s.fert ? 'f3' : 'perk', rewardText: s.rewardText, rewardFertility: s.fert, description: s.description, publisherId: s.publisherId, publisherType: s.partnerId ? 'partner' : 'person', partnerId: s.partnerId, status: s.status as 'approved', createdAt: at(s.date) })
        .run()
      s.claims.forEach(([userId, status], i) => {
        const id = `tc_${s.id}_${i + 1}`
        tx.insert(t.taskClaims).values({ id, taskId: s.id, userId, status, confirmedBy: status === 'confirmed' ? 'm_admin' : null, createdAt: at(s.date, '12:00') + i }).run()
        if (status === 'confirmed') {
          tx.insert(t.fertilityLedger).values({ id: `l_task_${id}`, userId, amount: s.fert, source: 'task', refId: id, stationId: s.stationId, text: `${s.title}（公告任务确认）`, date: s.date, createdAt: at(s.date, '17:00') }).run()
        }
      })
    }

    // ── 问答 ──
    type OldQ = { _id: string; title: string; askerId: string }
    type OldA = { _id: string; questionId: string; byId: string; role: 'host' | 'expert' | 'member'; text: string; endorsed: boolean }
    read<OldQ[]>('questions').forEach((q, i) => tx.insert(t.questions).values({ id: q._id, title: q.title, askerId: q.askerId, createdAt: at('2026-11-18') + i * 86400000 }).run())
    read<OldA[]>('question_replies').forEach((a, i) =>
      tx.insert(t.answers).values({ id: a._id, questionId: a.questionId, userId: a.byId, roleLabel: a.role, text: a.text, endorsed: a.endorsed, endorsedBy: a.endorsed ? 'm_chen' : null, createdAt: at('2026-11-19') + i * 86400000 }).run(),
    )
    tx.insert(t.fertilityLedger).values({ id: 'l_honor_endorse_qr1', userId: 'm_zhou', amount: 0, source: 'honor', refId: 'endorse_qr1', text: '回答获专家认可', date: '2026-11-20', createdAt: at('2026-11-20') }).run()

    // ── 留言与加入申请 ──
    tx.insert(t.comments).values({ id: 'c_1', stationId: 'st_xizhou', userId: 'm_ayang', text: '第一次投就赶上收获日', status: 'approved', createdAt: at('2026-11-03') }).run()
    tx.insert(t.comments).values({ id: 'c_2', stationId: 'st_xizhou', userId: 'm_xiaoman', text: '我投的那桶也在这一轮里', status: 'pending', createdAt: at('2026-11-28') }).run()
    tx.insert(t.joinApplications).values({ id: 'ja1', userId: 'm_ayang', identity: 'station', nickname: '示例·阿杨', area: '喜洲', phone: '13900001234', note: '自家院子想设一个堆肥站', status: 'handled', handledBy: 'm_admin', createdAt: at('2026-11-10') }).run()
    tx.insert(t.joinApplications).values({ id: 'ja2', userId: 'u_xiaoluo', identity: 'member', nickname: '示例·小罗', area: '下关', phone: '13800006721', note: '住在下关，想就近参加投递', createdAt: at('2026-11-28', '20:14') }).run()

    tx.insert(t.settings).values({ key: 'rice_rate', value: '50' }).run()
  })
}

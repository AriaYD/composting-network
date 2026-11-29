import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Deps, type User, parseBody, requireRole, requireUser } from '../context.js'
import { answers, communityEvents, knowledgeCards, questions, stations, taskClaims, tasks } from '../db/schema.js'
import { REWARDS, TASK_TYPES } from '../lib/constants.js'
import { KNOWLEDGE } from '../lib/knowledge.js'
import { bad, bjDate, conflict, forbidden, km, maskPhone, newId, notFound } from '../lib/util.js'
import { addLedger } from '../services/fertility.js'
import { isHostOf, shortName, userRef, usersById } from '../services/view.js'
import { ricePostOf } from './feed.js'

export function communityRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db } = deps

  const stationNames = () => new Map(db.select({ id: stations.id, name: stations.name }).from(stations).all().map((s) => [s.id, s.name]))

  /** 以商户身份发布时，必须是该商户的主理人 */
  const ownPartner = (user: User, partnerId: string | null | undefined) => {
    if (!partnerId) return null
    const p = db.select().from(stations).where(and(eq(stations.id, partnerId), eq(stations.type, 'partner'))).get()
    if (!p || p.hostId !== user.id) throw forbidden('只能以自己主理的商户身份发布')
    return p
  }

  // ── 科普 ──
  app.get('/api/knowledge', (c) => {
    const cards = db.select().from(knowledgeCards).orderBy(asc(knowledgeCards.sort)).all()
    return c.json({
      categories: KNOWLEDGE.map((k) => ({
        ...k,
        cards: cards.filter((x) => x.category === k.key).map((x) => ({ id: x.id, title: x.title, meta: x.meta })),
      })),
    })
  })

  app.post('/api/knowledge', async (c) => {
    const user = requireRole(c, 'expert', 'admin')
    const body = await parseBody(
      c,
      z.object({ category: z.enum(['hot', 'worm', 'bsf', 'enzyme']), title: z.string().trim().min(1, '请填写标题').max(40), meta: z.string().trim().max(10).default('') }),
    )
    const id = newId('kc_')
    const sort = Number(db.select({ m: sql<number>`coalesce(max(${knowledgeCards.sort}), 0)` }).from(knowledgeCards).get()?.m ?? 0) + 1
    db.insert(knowledgeCards).values({ id, ...body, signedBy: user.id, sort }).run()
    return c.json({ id })
  })

  // ── 各地活动 ──
  app.get('/api/events', (c) => {
    const viewer = c.get('user')
    const lat = Number(c.req.query('lat'))
    const lng = Number(c.req.query('lng'))
    const here = c.req.query('lat') && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
    const rows = db.select().from(communityEvents).where(eq(communityEvents.status, 'approved')).orderBy(asc(communityEvents.date)).all()
    const byId = usersById(deps, rows.map((r) => r.organizerId))
    const names = stationNames()
    const weekAgo = deps.now() - 7 * 86400000
    const items = rows.map((e) => ({
      id: e.id,
      title: e.title,
      city: e.city,
      district: e.district,
      km: here && e.lat !== null && e.lng !== null ? km(here, { lat: e.lat, lng: e.lng }) : null,
      date: e.date,
      timeText: e.timeText,
      description: e.description,
      organizer: userRef(byId.get(e.organizerId), viewer),
      organizerType: e.organizerType,
      organizerName: e.partnerId ? (names.get(e.partnerId) ?? '') : userRef(byId.get(e.organizerId), viewer).name,
      isNew: e.createdAt >= weekAgo,
    }))
    return c.json({ items, cities: [...new Set(rows.map((r) => r.city))] })
  })

  app.post('/api/events', async (c) => {
    const user = requireUser(c)
    const body = await parseBody(
      c,
      z.object({
        title: z.string().trim().min(1, '请填写活动标题').max(60),
        city: z.string().trim().min(1, '请填写城市').max(20),
        district: z.string().trim().max(20).default(''),
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '请选择日期'),
        timeText: z.string().trim().max(40).default(''),
        description: z.string().trim().max(500).default(''),
        asPartnerId: z.string().nullish(),
      }),
    )
    const partner = ownPartner(user, body.asPartnerId)
    const id = newId('ev_')
    const { asPartnerId: _omit, ...fields } = body
    db.insert(communityEvents)
      .values({ id, ...fields, organizerId: user.id, organizerType: partner ? 'partner' : 'person', partnerId: partner?.id ?? null, createdAt: deps.now() })
      .run()
    return c.json({ id, status: 'pending' })
  })

  // ── 任务 ──
  const taskView = (t: typeof tasks.$inferSelect, viewer: User | null, byId: Map<string, User>, names: Map<string, string>) => {
    const claims = db.select().from(taskClaims).where(eq(taskClaims.taskId, t.id)).all()
    const claimed = !!viewer && claims.some((x) => x.userId === viewer.id)
    const publisher = byId.get(t.publisherId)
    return {
      id: t.id,
      title: t.title,
      type: t.type,
      place: t.place || shortName(names.get(t.stationId ?? '') ?? ''),
      timeText: t.timeText,
      description: t.description,
      rewardText: t.rewardText,
      publisher: userRef(publisher, viewer),
      publisherType: t.publisherType,
      publisherName: t.partnerId ? (names.get(t.partnerId) ?? '') : userRef(publisher, viewer).name,
      need: t.need,
      got: claims.length,
      claimed,
      contact: claimed || !t.contactAfterClaim ? maskIfHidden(publisher?.phone, claimed) : null,
      rice: ricePostOf(deps, 'task', t.id),
    }
  }
  // 领取人能看到完整手机号；选择公开联系方式的任务，未领取的人只看到打码号码
  const maskIfHidden = (phone: string | null | undefined, claimed: boolean) => (phone ? (claimed ? phone : maskPhone(phone)) : null)

  app.get('/api/tasks', (c) => {
    const rows = db.select().from(tasks).where(eq(tasks.status, 'approved')).orderBy(desc(tasks.createdAt)).all()
    const byId = usersById(deps, rows.map((r) => r.publisherId))
    const names = stationNames()
    return c.json({ items: rows.map((t) => taskView(t, c.get('user'), byId, names)) })
  })

  app.get('/api/tasks/:id', (c) => {
    const t = db.select().from(tasks).where(eq(tasks.id, c.req.param('id'))).get()
    const viewer = c.get('user')
    // 未通过审核的任务只有发布人和管理员能看
    if (!t || (t.status !== 'approved' && !(viewer && (viewer.id === t.publisherId || viewer.role === 'admin')))) throw notFound('没有这个任务')
    return c.json(taskView(t, viewer, usersById(deps, [t.publisherId]), stationNames()))
  })

  app.post('/api/tasks', async (c) => {
    const user = requireUser(c)
    const body = await parseBody(
      c,
      z.object({
        title: z.string().trim().min(1, '请填写任务标题').max(60),
        type: z.enum(TASK_TYPES as [string, ...string[]]),
        stationId: z.string().nullish(),
        place: z.string().trim().max(60).default(''),
        timeText: z.string().trim().max(40).default(''),
        need: z.number().int().min(1, '人数至少为 1').max(99),
        reward: z.enum(['f1', 'f3', 'perk', 'free']),
        description: z.string().trim().max(500).default(''),
        contactAfterClaim: z.boolean().default(true),
        asPartnerId: z.string().nullish(),
      }),
    )
    const partner = ownPartner(user, body.asPartnerId)
    const station = body.stationId ? db.select().from(stations).where(eq(stations.id, body.stationId)).get() : null
    if (body.stationId && !station) throw bad('没有这个站')
    if (!station && !body.place) throw bad('请填写地点')
    const reward = REWARDS[body.reward]
    const id = newId('task_')
    db.insert(tasks)
      .values({
        id,
        title: body.title,
        type: body.type,
        stationId: station?.id ?? null,
        place: station ? '' : body.place,
        timeText: body.timeText,
        need: body.need,
        reward: body.reward,
        rewardText: reward.text,
        rewardFertility: reward.fertility,
        description: body.description,
        publisherId: user.id,
        publisherType: partner ? 'partner' : 'person',
        partnerId: partner?.id ?? null,
        contactAfterClaim: body.contactAfterClaim,
        createdAt: deps.now(),
      })
      .run()
    return c.json({ id, status: 'pending' })
  })

  app.post('/api/tasks/:id/claim', (c) => {
    const user = requireUser(c)
    const t = db.select().from(tasks).where(eq(tasks.id, c.req.param('id'))).get()
    if (!t || t.status !== 'approved') throw notFound('没有这个任务')
    if (t.publisherId === user.id) throw bad('不能领取自己发布的任务')
    const got = db.transaction((tx) => {
      const claims = tx.select().from(taskClaims).where(eq(taskClaims.taskId, t.id)).all()
      if (claims.some((x) => x.userId === user.id)) throw conflict('already_claimed', '你已经领取过了')
      if (claims.length >= t.need) throw conflict('task_full', '已经满员了')
      tx.insert(taskClaims).values({ id: newId('tc_'), taskId: t.id, userId: user.id, createdAt: deps.now() }).run()
      return claims.length + 1
    })
    return c.json({ claimed: true, got })
  })

  app.post('/api/task-claims/:id/confirm', (c) => {
    const user = requireUser(c)
    const claim = db.select().from(taskClaims).where(eq(taskClaims.id, c.req.param('id'))).get()
    const t = claim && db.select().from(tasks).where(eq(tasks.id, claim.taskId)).get()
    if (!claim || !t) throw notFound('没有这条领取记录')
    const allowed = user.role === 'admin' || t.publisherId === user.id || (!!t.stationId && user.role === 'host' && isHostOf(deps, user, t.stationId))
    if (!allowed) throw forbidden('只有发布人、本站主理人或管理员可以确认')
    const now = deps.now()
    db.transaction((tx) => {
      tx.update(taskClaims).set({ status: 'confirmed', confirmedBy: user.id }).where(eq(taskClaims.id, claim.id)).run()
      // 流水按领取记录去重，重复确认不会重复加分
      addLedger(tx, {
        userId: claim.userId,
        amount: t.rewardFertility,
        source: 'task',
        refId: claim.id,
        stationId: t.stationId,
        text: `任务：${t.title}（已确认）`,
        date: bjDate(now),
        createdAt: now,
      })
    })
    return c.json({ ok: true, fertility: t.rewardFertility })
  })

  // ── 问答 ──
  app.get('/api/questions', (c) => {
    const viewer = c.get('user')
    const qs = db.select().from(questions).orderBy(desc(questions.createdAt)).all()
    const as = db.select().from(answers).orderBy(desc(answers.endorsed), asc(answers.createdAt)).all()
    const byId = usersById(deps, [...qs.map((q) => q.askerId), ...as.map((a) => a.userId)])
    return c.json({
      items: qs.map((q) => ({
        id: q.id,
        title: q.title,
        asker: userRef(byId.get(q.askerId), viewer),
        date: bjDate(q.createdAt),
        answers: as
          .filter((a) => a.questionId === q.id)
          .map((a) => ({ id: a.id, user: userRef(byId.get(a.userId), viewer), roleLabel: a.roleLabel, text: a.text, endorsed: a.endorsed })),
      })),
    })
  })

  app.post('/api/questions', async (c) => {
    const user = requireUser(c)
    const { title } = await parseBody(c, z.object({ title: z.string().trim().min(1, '请写下你的问题').max(200, '问题最多 200 字') }))
    const id = newId('q_')
    db.insert(questions).values({ id, title, askerId: user.id, createdAt: deps.now() }).run()
    return c.json({ id })
  })

  app.post('/api/questions/:id/answers', async (c) => {
    const user = requireUser(c)
    const q = db.select().from(questions).where(eq(questions.id, c.req.param('id'))).get()
    if (!q) throw notFound('没有这个问题')
    const { text } = await parseBody(c, z.object({ text: z.string().trim().min(1, '请写下回答').max(1000, '回答最多 1000 字') }))
    const id = newId('a_')
    const roleLabel = user.role === 'expert' ? 'expert' : user.role === 'host' ? 'host' : 'member'
    db.insert(answers).values({ id, questionId: q.id, userId: user.id, roleLabel, text, createdAt: deps.now() }).run()
    return c.json({ id })
  })

  app.post('/api/answers/:id/endorse', async (c) => {
    const user = requireRole(c, 'expert', 'admin')
    const { endorsed } = await parseBody(c, z.object({ endorsed: z.boolean().default(true) }))
    const a = db.select().from(answers).where(eq(answers.id, c.req.param('id'))).get()
    if (!a) throw notFound('没有这条回答')
    const now = deps.now()
    db.transaction((tx) => {
      tx.update(answers).set({ endorsed, endorsedBy: endorsed ? user.id : null }).where(eq(answers.id, a.id)).run()
      if (endorsed) addLedger(tx, { userId: a.userId, amount: 0, source: 'honor', refId: `endorse_${a.id}`, text: '回答获专家认可', date: bjDate(now), createdAt: now })
    })
    return c.json({ ok: true })
  })

  return app
}

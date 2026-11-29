import { and, asc, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Deps, parseBody, requireRole, requireUser } from '../context.js'
import {
  answers,
  comments,
  communityEvents,
  joinApplications,
  knowledgeCards,
  questions,
  records,
  roundEvents,
  rounds,
  stationProfiles,
  stations,
  taskClaims,
  tasks,
  testRequests,
  users,
} from '../db/schema.js'
import { CONTAINERS } from '../lib/constants.js'
import { bad, bjDate, bjMonth, bjShort, conflict, forbidden, newId, notFound } from '../lib/util.js'
import { fertilityByStation } from '../services/fertility.js'
import { completeness, draftSnapshot, ensureProfile } from '../services/profiles.js'
import { hostedPlaces, isHostOf, requireHostOf, shortName, userRef, usersById } from '../services/view.js'

const count = (row: { c: number } | undefined) => Number(row?.c ?? 0)

export function workbenchRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db } = deps

  // ── 申请加入 ──
  app.post('/api/applications', async (c) => {
    const user = requireUser(c)
    const body = await parseBody(
      c,
      z.object({
        identity: z.enum(['station', 'partner', 'member']),
        nickname: z.string().trim().min(1, '请填写称呼').max(20),
        area: z.string().trim().min(1, '请填写所在区域').max(40),
        note: z.string().trim().max(200).default(''),
        phone: z.string().regex(/^\d{11}$/, '请输入 11 位手机号').optional(),
      }),
    )
    // 联系方式用登录账号的手机号；账号没有手机号时用这次填写的并写回账号
    const phone = user.phone ?? body.phone
    if (!phone) throw bad('请填写联系手机')
    if (!user.phone) db.update(users).set({ phone }).where(eq(users.id, user.id)).run()
    const id = newId('ja_')
    db.insert(joinApplications).values({ id, userId: user.id, identity: body.identity, nickname: body.nickname, area: body.area, note: body.note, phone, createdAt: deps.now() }).run()
    return c.json({ id })
  })

  // ── 主理人 ──
  app.get('/api/workbench/host', (c) => {
    const user = requireRole(c, 'host', 'admin')
    const mine = (user.role === 'admin' ? db.select().from(stations).all() : hostedPlaces(deps, user.id)).filter((s) => s.type === 'station')
    const station = mine.find((s) => s.id === c.req.query('stationId')) ?? mine[0]
    if (!station) throw notFound('你还没有主理的站')

    const pendingRecords = db
      .select()
      .from(records)
      .where(and(eq(records.stationId, station.id), isNull(records.confirmedAt), isNull(records.partnerId)))
      .orderBy(desc(records.createdAt))
      .limit(50)
      .all()
    const stationTasks = db.select().from(tasks).where(eq(tasks.stationId, station.id)).all()
    const claims = stationTasks.length
      ? db
          .select()
          .from(taskClaims)
          .where(and(inArray(taskClaims.taskId, stationTasks.map((t) => t.id)), eq(taskClaims.status, 'claimed')))
          .orderBy(asc(taskClaims.createdAt))
          .all()
      : []
    const byId = usersById(deps, [...pendingRecords.map((r) => r.userId), ...claims.map((x) => x.userId)])
    const month = bjMonth(deps.now())
    const monthDeliveries = count(
      db
        .select({ c: sql<number>`count(*)` })
        .from(records)
        .where(and(eq(records.stationId, station.id), gte(records.date, `${month}-01`)))
        .get(),
    )
    const members = count(db.select({ c: sql<number>`count(*)` }).from(users).where(eq(users.stationId, station.id)).get())
    const prof = ensureProfile(deps, station)
    const all = db.select().from(rounds).where(eq(rounds.stationId, station.id)).orderBy(desc(rounds.createdAt)).all()
    const round = all.find((r) => r.status !== 'done') ?? all[0]
    const testPending = round
      ? !!db
          .select()
          .from(testRequests)
          .where(and(eq(testRequests.roundId, round.id), eq(testRequests.status, 'pending')))
          .get()
      : false

    return c.json({
      station: { id: station.id, name: station.name },
      stations: mine.map((s) => ({ id: s.id, name: s.name })),
      kpi: { fertility: fertilityByStation(deps).get(station.id) ?? 0, monthDeliveries, pending: pendingRecords.length + claims.length, members },
      records: pendingRecords.map((r) => ({
        id: r.id,
        user: userRef(byId.get(r.userId), user),
        text: `${CONTAINERS.find((x) => x.key === r.containerKey)?.name ?? ''}×${r.count}`,
        time: bjShort(r.createdAt),
        photos: r.photos.length,
      })),
      claims: claims.map((x) => {
        const t = stationTasks.find((y) => y.id === x.taskId)!
        return { id: x.id, user: userRef(byId.get(x.userId), user), taskTitle: t.title, timeText: t.timeText }
      }),
      profile: { status: prof.status, completeness: completeness(draftSnapshot(deps, station, prof)).completeness },
      round: round ? { id: round.id, title: round.title, testPending } : null,
    })
  })

  app.post('/api/test-requests', async (c) => {
    const user = requireUser(c)
    const { roundId } = await parseBody(c, z.object({ roundId: z.string() }))
    const round = db.select().from(rounds).where(eq(rounds.id, roundId)).get()
    if (!round) throw notFound('没有这一轮')
    requireHostOf(deps, user, round.stationId)
    const pending = db
      .select()
      .from(testRequests)
      .where(and(eq(testRequests.roundId, round.id), eq(testRequests.status, 'pending')))
      .get()
    if (pending) throw conflict('already_requested', '这一轮已经在等检测了')
    const id = newId('tr_')
    db.insert(testRequests).values({ id, roundId: round.id, stationId: round.stationId, requestedBy: user.id, createdAt: deps.now() }).run()
    return c.json({ id })
  })

  // ── 专家 ──
  const unanswered = () => db.select().from(questions).where(sql`NOT EXISTS (SELECT 1 FROM ${answers} WHERE ${answers.questionId} = ${questions.id})`).orderBy(asc(questions.createdAt)).all()

  app.get('/api/workbench/expert', (c) => {
    const user = requireRole(c, 'expert', 'admin')
    const tests = db
      .select({ t: testRequests, stationName: stations.name, roundTitle: rounds.title })
      .from(testRequests)
      .innerJoin(stations, eq(stations.id, testRequests.stationId))
      .innerJoin(rounds, eq(rounds.id, testRequests.roundId))
      .where(eq(testRequests.status, 'pending'))
      .orderBy(asc(testRequests.createdAt))
      .all()
    const qs = unanswered()
    const byId = usersById(deps, qs.map((q) => q.askerId))
    return c.json({
      kpi: {
        tests: tests.length,
        unanswered: qs.length,
        endorsed: count(db.select({ c: sql<number>`count(*)` }).from(answers).where(eq(answers.endorsedBy, user.id)).get()),
        cards: count(db.select({ c: sql<number>`count(*)` }).from(knowledgeCards).where(eq(knowledgeCards.signedBy, user.id)).get()),
      },
      tests: tests.map((x) => ({ id: x.t.id, stationName: x.stationName, roundTitle: x.roundTitle.split(' · ')[0] })),
      questions: qs.map((q) => ({ id: q.id, title: q.title, asker: userRef(byId.get(q.askerId), user) })),
    })
  })

  app.post('/api/test-requests/:id/result', async (c) => {
    const user = requireRole(c, 'expert', 'admin')
    const body = await parseBody(
      c,
      z.object({
        temperature: z.string().trim().max(20).default(''),
        moisture: z.string().trim().max(20).default(''),
        maturity: z.string().trim().min(1, '请填写腐熟情况').max(40),
        pass: z.boolean(),
      }),
    )
    const req = db.select().from(testRequests).where(eq(testRequests.id, c.req.param('id'))).get()
    if (!req) throw notFound('没有这条检测申请')
    const now = deps.now()
    const done = db.transaction((tx) => {
      const res = tx
        .update(testRequests)
        .set({ ...body, status: 'done', testedBy: user.id, doneAt: now })
        .where(and(eq(testRequests.id, req.id), eq(testRequests.status, 'pending')))
        .run()
      if (res.changes === 0) return false
      const parts = [body.temperature && `温度 ${body.temperature}`, body.moisture && `湿度${body.moisture}`, body.maturity].filter(Boolean)
      tx.insert(roundEvents).values({ id: newId('re_'), roundId: req.roundId, type: '检测', date: bjDate(now), text: parts.join(' · '), pass: body.pass }).run()
      return true
    })
    if (!done) throw conflict('already_done', '这条检测已经录入过了')
    return c.json({ ok: true })
  })

  // ── 管理员 ──
  app.get('/api/workbench/admin', (c) => {
    const user = requireRole(c, 'admin')
    const pendingComments = db
      .select({ cm: comments, stationName: stations.name })
      .from(comments)
      .innerJoin(stations, eq(stations.id, comments.stationId))
      .where(eq(comments.status, 'pending'))
      .orderBy(asc(comments.createdAt))
      .all()
    const byId = usersById(deps, pendingComments.map((x) => x.cm.userId))
    const n = (table: typeof joinApplications | typeof stationProfiles | typeof tasks | typeof communityEvents) =>
      count(db.select({ c: sql<number>`count(*)` }).from(table).where(eq(table.status, 'pending')).get())
    return c.json({
      kpi: {
        applications: n(joinApplications),
        comments: pendingComments.length,
        unanswered: unanswered().length,
        profiles: n(stationProfiles),
        tasks: n(tasks),
        events: n(communityEvents),
      },
      comments: pendingComments.map((x) => ({ id: x.cm.id, text: x.cm.text, user: userRef(byId.get(x.cm.userId), user), stationName: shortName(x.stationName) })),
    })
  })

  // ── 留言 ──
  app.post('/api/comments', async (c) => {
    const user = requireUser(c)
    const body = await parseBody(c, z.object({ stationId: z.string(), text: z.string().trim().min(1, '请写下留言').max(200, '留言最多 200 字') }))
    if (!db.select().from(stations).where(eq(stations.id, body.stationId)).get()) throw notFound('没有这个站')
    const id = newId('cm_')
    db.insert(comments).values({ id, stationId: body.stationId, userId: user.id, text: body.text, createdAt: deps.now() }).run()
    return c.json({ id, status: 'pending' })
  })

  app.post('/api/comments/:id/moderate', async (c) => {
    const user = requireUser(c)
    const { action } = await parseBody(c, z.object({ action: z.enum(['approve', 'reject']) }))
    const cm = db.select().from(comments).where(eq(comments.id, c.req.param('id'))).get()
    if (!cm) throw notFound('没有这条留言')
    // 主理人只能审自己站的留言
    if (!(user.role === 'admin' || (user.role === 'host' && isHostOf(deps, user, cm.stationId)))) throw forbidden()
    db.update(comments).set({ status: action === 'approve' ? 'approved' : 'rejected' }).where(eq(comments.id, cm.id)).run()
    return c.json({ ok: true })
  })

  return app
}

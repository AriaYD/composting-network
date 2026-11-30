import { and, asc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Deps, parseBody, requireRole } from '../context.js'
import { communityEvents, joinApplications, settings, stationProfiles, stations, tasks, users } from '../db/schema.js'
import { bad, bjShort, conflict, maskPhone, notFound } from '../lib/util.js'
import { completeness, draftSnapshot } from '../services/profiles.js'
import { userRef, usersById } from '../services/view.js'
import { riceRate } from './me.js'

export function adminRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db } = deps

  app.get('/api/admin/review', (c) => {
    const admin = requireRole(c, 'admin')
    const apps = db.select().from(joinApplications).where(eq(joinApplications.status, 'pending')).orderBy(asc(joinApplications.createdAt)).all()
    const profs = db
      .select({ p: stationProfiles, s: stations })
      .from(stationProfiles)
      .innerJoin(stations, eq(stations.id, stationProfiles.stationId))
      .where(eq(stationProfiles.status, 'pending'))
      .all()
    const pendingTasks = db.select().from(tasks).where(eq(tasks.status, 'pending')).orderBy(asc(tasks.createdAt)).all()
    const pendingEvents = db.select().from(communityEvents).where(eq(communityEvents.status, 'pending')).orderBy(asc(communityEvents.createdAt)).all()
    const byId = usersById(deps, [...pendingTasks.map((t) => t.publisherId), ...pendingEvents.map((e) => e.organizerId)])
    const places = db.select({ id: stations.id, name: stations.name, type: stations.type }).from(stations).orderBy(asc(stations.createdAt)).all()
    const names = new Map(places.map((s) => [s.id, s.name]))
    const who = (userId: string, partnerId: string | null) => (partnerId ? (names.get(partnerId) ?? '') : userRef(byId.get(userId), admin).name)
    return c.json({
      places,
      applications: apps.map((a) => ({
        id: a.id,
        nickname: a.nickname,
        identity: a.identity,
        area: a.area,
        phone: maskPhone(a.phone),
        note: a.note,
        time: bjShort(a.createdAt),
      })),
      profiles: profs.map(({ p, s }) => {
        const snap = draftSnapshot(deps, s, p)
        return { stationId: s.id, name: snap.name, ...completeness(snap) }
      }),
      tasks: pendingTasks.map((t) => ({
        id: t.id,
        title: t.title,
        publisherName: who(t.publisherId, t.partnerId),
        rewardText: t.rewardText,
        place: t.place || (names.get(t.stationId ?? '') ?? ''),
        timeText: t.timeText,
        description: t.description,
      })),
      events: pendingEvents.map((e) => ({
        id: e.id,
        title: e.title,
        city: e.city,
        district: e.district,
        date: e.date,
        timeText: e.timeText,
        description: e.description,
        organizerName: who(e.organizerId, e.partnerId),
      })),
    })
  })

  // 标记已处理。堆肥站 / 伙伴商户的申请可以同时把一个站交给申请人：申请人成为该站主理人（田垄、资料都归他管）
  app.post('/api/admin/applications/:id/handle', async (c) => {
    const admin = requireRole(c, 'admin')
    const { stationId } = await parseBody(c, z.object({ stationId: z.string().max(64).optional() }))
    db.transaction((tx) => {
      const a = tx.select().from(joinApplications).where(eq(joinApplications.id, c.req.param('id'))).get()
      if (!a) throw notFound('没有这条申请')
      if (stationId) {
        if (a.status !== 'pending') throw conflict('not_pending', '这条申请已经处理过了')
        const place = tx.select().from(stations).where(eq(stations.id, stationId)).get()
        if (!place) throw notFound('没有这个站')
        if (!a.userId || a.identity !== place.type) throw bad('这条申请不能接手这个站')
        tx.update(stations).set({ hostId: a.userId }).where(eq(stations.id, place.id)).run()
        tx.update(users).set({ role: 'host' }).where(and(eq(users.id, a.userId), eq(users.role, 'member'))).run()
      }
      tx.update(joinApplications).set({ status: 'handled', handledBy: admin.id }).where(eq(joinApplications.id, a.id)).run()
    })
    return c.json({ ok: true })
  })

  const reviewBody = z.object({ action: z.enum(['approve', 'reject']), comment: z.string().trim().max(200).default('') })

  app.post('/api/admin/profiles/:stationId/review', async (c) => {
    requireRole(c, 'admin')
    const { action, comment } = await parseBody(c, reviewBody)
    const station = db.select().from(stations).where(eq(stations.id, c.req.param('stationId'))).get()
    const prof = station && db.select().from(stationProfiles).where(eq(stationProfiles.stationId, station.id)).get()
    if (!station || !prof) throw notFound('没有这张资料卡')
    if (prof.status !== 'pending') throw conflict('not_pending', '这张资料卡不在待审核状态')
    const now = deps.now()
    if (action === 'approve') {
      const snap = draftSnapshot(deps, station, prof)
      db.transaction((tx) => {
        // 通过：更新前台快照，站名和区域同步到站点
        tx.update(stationProfiles).set({ status: 'published', published: snap, reviewComment: '', reviewedAt: now }).where(eq(stationProfiles.stationId, station.id)).run()
        tx.update(stations).set({ name: snap.name, area: snap.area }).where(eq(stations.id, station.id)).run()
      })
    } else {
      db.update(stationProfiles).set({ status: 'draft', reviewComment: comment, reviewedAt: now }).where(eq(stationProfiles.stationId, station.id)).run()
    }
    return c.json({ ok: true })
  })

  app.post('/api/admin/tasks/:id/review', async (c) => {
    requireRole(c, 'admin')
    const { action, comment } = await parseBody(c, reviewBody)
    const res = db
      .update(tasks)
      .set({ status: action === 'approve' ? 'approved' : 'rejected', reviewComment: comment })
      .where(and(eq(tasks.id, c.req.param('id')), eq(tasks.status, 'pending')))
      .run()
    if (res.changes === 0) throw notFound('没有待审的这个任务')
    return c.json({ ok: true })
  })

  app.post('/api/admin/events/:id/review', async (c) => {
    requireRole(c, 'admin')
    const { action } = await parseBody(c, reviewBody)
    const res = db
      .update(communityEvents)
      .set({ status: action === 'approve' ? 'approved' : 'rejected' })
      .where(and(eq(communityEvents.id, c.req.param('id')), eq(communityEvents.status, 'pending')))
      .run()
    if (res.changes === 0) throw notFound('没有待审的这个活动')
    return c.json({ ok: true })
  })

  app.get('/api/admin/settings', (c) => {
    requireRole(c, 'admin')
    return c.json({ riceRate: riceRate(deps) })
  })

  app.put('/api/admin/settings', async (c) => {
    requireRole(c, 'admin')
    const { riceRate: rate } = await parseBody(c, z.object({ riceRate: z.number().int().min(1, '比例至少为 1').max(100000, '比例最多 100000') }))
    db.insert(settings).values({ key: 'rice_rate', value: String(rate) }).onConflictDoUpdate({ target: settings.key, set: { value: String(rate) } }).run()
    return c.json({ riceRate: rate })
  })

  return app
}

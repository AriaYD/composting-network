import { and, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Ctx, type Deps, parseBody, requireRole, requireUser } from '../context.js'
import { stationImages, stationProfiles, stations } from '../db/schema.js'
import { BLACKLIST, TAG_OPTIONS } from '../lib/constants.js'
import { HttpError, bad, conflict, newId, notFound } from '../lib/util.js'
import { completeness, draftSnapshot, ensureProfile } from '../services/profiles.js'
import { requireHostOf } from '../services/view.js'
import { UPLOAD_URL } from './records.js'

export function profileRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db } = deps

  /** 取站点并校验当前用户能管理它 */
  const owned = (c: Ctx) => {
    const user = requireUser(c)
    const station = db.select().from(stations).where(eq(stations.id, c.req.param('stationId')!)).get()
    if (!station) throw notFound('没有这个站')
    requireHostOf(deps, user, station.id)
    return { user, station }
  }

  const view = (station: typeof stations.$inferSelect) => {
    const prof = ensureProfile(deps, station)
    const snap = draftSnapshot(deps, station, prof)
    return {
      stationId: station.id,
      type: station.type,
      status: prof.status,
      ...completeness(snap),
      reviewComment: prof.reviewComment,
      name: snap.name,
      area: snap.area,
      showAddress: prof.showAddress,
      showContact: prof.showContact,
      address: snap.address,
      contact: snap.contact,
      oneLine: snap.oneLine,
      intro: snap.intro,
      tags: snap.tags,
      guide: snap.guide,
      warning: snap.warning,
      openHours: snap.openHours,
      extraReject: snap.extraReject,
      images: snap.images,
      tagOptions: TAG_OPTIONS,
      blacklist: BLACKLIST,
    }
  }

  app.get('/api/profiles', (c) => {
    const user = requireUser(c)
    const list = db
      .select()
      .from(stations)
      .where(user.role === 'admin' ? undefined : eq(stations.hostId, user.id))
      .orderBy(sql`${stations.type} DESC, ${stations.createdAt} ASC`)
      .all()
    if (user.role !== 'admin' && list.length === 0) requireRole(c, 'host', 'admin')
    return c.json({
      items: list.map((s) => {
        const prof = ensureProfile(deps, s)
        const snap = draftSnapshot(deps, s, prof)
        return { stationId: s.id, name: snap.name, type: s.type, status: prof.status, completeness: completeness(snap).completeness }
      }),
    })
  })

  app.get('/api/profiles/:stationId', (c) => c.json(view(owned(c).station)))

  const text = (max: number) => z.string().trim().max(max)
  // 白名单：只有这些字段能被保存
  const editable = z
    .object({
      name: text(40),
      area: text(40),
      showAddress: z.boolean(),
      showContact: z.boolean(),
      address: text(120),
      contact: text(60),
      oneLine: text(80),
      intro: text(1000),
      tags: z.array(z.enum(TAG_OPTIONS as [string, ...string[]])).max(TAG_OPTIONS.length),
      guide: z.array(text(120)).max(12),
      warning: text(200),
      openHours: text(80),
      extraReject: text(200),
    })
    .partial()
    .strict()

  app.put('/api/profiles/:stationId', async (c) => {
    const { user, station } = owned(c)
    const body = await parseBody(c, editable)
    ensureProfile(deps, station)
    if (body.tags) body.tags = [...new Set(body.tags)]
    if (body.guide) body.guide = body.guide.filter(Boolean)
    // 保存即回到草稿；前台继续显示上一次发布的快照
    db.update(stationProfiles)
      .set({ ...body, status: 'draft', updatedBy: user.id, updatedAt: deps.now() })
      .where(eq(stationProfiles.stationId, station.id))
      .run()
    return c.json(view(station))
  })

  const touchDraft = (stationId: string, userId: string) =>
    db.update(stationProfiles).set({ status: 'draft', updatedBy: userId, updatedAt: deps.now() }).where(eq(stationProfiles.stationId, stationId)).run()

  app.post('/api/profiles/:stationId/images', async (c) => {
    const { user, station } = owned(c)
    const body = await parseBody(c, z.object({ url: z.string().regex(UPLOAD_URL, '图片地址不对'), caption: z.string().trim().max(40).default('') }))
    ensureProfile(deps, station)
    const count = Number(db.select({ c: sql<number>`count(*)` }).from(stationImages).where(eq(stationImages.stationId, station.id)).get()?.c ?? 0)
    if (count >= 12) throw bad('图片最多 12 张')
    db.insert(stationImages)
      .values({ id: newId('img_'), stationId: station.id, url: body.url, caption: body.caption, isCover: count === 0, sort: count })
      .run()
    touchDraft(station.id, user.id)
    return c.json(view(station))
  })

  app.delete('/api/profiles/:stationId/images/:imageId', (c) => {
    const { user, station } = owned(c)
    db.delete(stationImages)
      .where(and(eq(stationImages.id, c.req.param('imageId')), eq(stationImages.stationId, station.id)))
      .run()
    touchDraft(station.id, user.id)
    return c.json(view(station))
  })

  app.post('/api/profiles/:stationId/images/:imageId/cover', (c) => {
    const { user, station } = owned(c)
    const img = db
      .select()
      .from(stationImages)
      .where(and(eq(stationImages.id, c.req.param('imageId')), eq(stationImages.stationId, station.id)))
      .get()
    if (!img) throw notFound('没有这张图片')
    db.transaction((tx) => {
      tx.update(stationImages).set({ isCover: false }).where(eq(stationImages.stationId, station.id)).run()
      tx.update(stationImages).set({ isCover: true }).where(eq(stationImages.id, img.id)).run()
    })
    touchDraft(station.id, user.id)
    return c.json(view(station))
  })

  app.post('/api/profiles/:stationId/submit', (c) => {
    const { station } = owned(c)
    const prof = ensureProfile(deps, station)
    if (prof.status === 'pending') throw conflict('already_submitted', '已经在审核中了')
    const { missing } = completeness(draftSnapshot(deps, station, prof))
    if (missing.length) throw new HttpError(400, 'incomplete', `还${missing.join('、')}`)
    db.update(stationProfiles).set({ status: 'pending', submittedAt: deps.now() }).where(eq(stationProfiles.stationId, station.id)).run()
    return c.json(view(station))
  })

  return app
}

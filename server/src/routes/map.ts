import { and, asc, desc, eq, ne, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Deps, parseBody, requireUser } from '../context.js'
import { records, roundEvents, rounds, stationImages, stationProfiles, stations, users } from '../db/schema.js'
import { BLACKLIST, ROUND_STATUS_TEXT } from '../lib/constants.js'
import { bad, bjMonth, forbidden, notFound } from '../lib/util.js'
import { fertilityByStation, partnerStats, rankedFertilityByUser } from '../services/fertility.js'
import { GRID, defaultPlots, normalizePlots } from '../services/plots.js'
import { draftSnapshot } from '../services/profiles.js'
import { isHostOf, shortName, userRef, usersById } from '../services/view.js'

const ROLE_TEXT: Record<string, string> = { host: '主理人', expert: '专家' }

export function mapRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db } = deps

  app.get('/api/map', (c) => {
    const fert = fertilityByStation(deps)
    const items = db
      .select()
      .from(stations)
      .where(ne(stations.status, 'paused'))
      .orderBy(desc(stations.type), asc(stations.createdAt))
      .all()
      .map((s) => ({
        id: s.id,
        type: s.type,
        name: s.name,
        area: s.area,
        status: s.status,
        lat: s.lat,
        lng: s.lng,
        fertility: s.type === 'station' ? (fert.get(s.id) ?? 0) : 0,
        category: s.category,
      }))
    return c.json({ items })
  })

  app.get('/api/rank', (c) => {
    const viewer = c.get('user')
    const fert = rankedFertilityByUser(deps)
    const stationNames = new Map(db.select({ id: stations.id, name: stations.name }).from(stations).all().map((s) => [s.id, s.name]))
    const person = db
      .select()
      .from(users)
      .where(and(ne(users.role, 'admin'), ne(users.visibility, 'anonymous')))
      .all()
      .map((u) => ({ u, fertility: fert.get(u.id) ?? 0 }))
      .filter((x) => x.fertility > 0)
      .sort((a, b) => b.fertility - a.fertility)
      .slice(0, 50)
      .map(({ u, fertility }) => {
        const ref = userRef(u, viewer)
        const st = u.stationId ? shortName(stationNames.get(u.stationId) ?? '') : ''
        return { user: ref, sub: ref.id ? [st, ROLE_TEXT[u.role]].filter(Boolean).join(' · ') : st, fertility }
      })
    const stats = partnerStats(deps)
    const partner = db
      .select()
      .from(stations)
      .where(and(eq(stations.type, 'partner'), ne(stations.status, 'paused')))
      .all()
      .map((p) => ({
        id: p.id,
        name: p.name,
        sub: [p.area, p.category].filter(Boolean).join(' · '),
        fertility: Math.round(stats.get(p.id)?.stdBuckets ?? 0),
      }))
      .sort((a, b) => b.fertility - a.fertility)
    return c.json({ person, partner })
  })

  app.get('/api/stations/:id', (c) => {
    const viewer = c.get('user')
    const s = db.select().from(stations).where(eq(stations.id, c.req.param('id'))).get()
    if (!s) throw notFound('没有这个站')
    const prof = db.select().from(stationProfiles).where(eq(stationProfiles.stationId, s.id)).get()
    const preview = c.req.query('preview') === '1' && !!viewer && isHostOf(deps, viewer, s.id)
    const snap = preview
      ? draftSnapshot(deps, s, prof)
      : prof?.published
        ? { ...prof.published, address: prof.showAddress ? prof.published.address : '', contact: prof.showContact ? prof.published.contact : '' }
        : null
    const cover = snap?.images.find((i) => i.isCover) ?? null
    const profile = snap && {
      oneLine: snap.oneLine,
      intro: snap.intro,
      tags: snap.tags,
      address: snap.address,
      contact: snap.contact,
      guide: snap.guide,
      warning: snap.warning,
      openHours: snap.openHours,
      extraReject: snap.extraReject,
      cover: cover && { url: cover.url, caption: cover.caption },
      images: snap.images.filter((i) => !i.isCover).map(({ id, url, caption }) => ({ id, url, caption })),
    }

    // 展示最接近收获的一轮：可取用 > 发酵中 > 填入中
    const all = db.select().from(rounds).where(eq(rounds.stationId, s.id)).orderBy(asc(rounds.createdAt)).all()
    const round = all.find((r) => r.status === 'harvesting') ?? all.find((r) => r.status === 'fermenting') ?? all[all.length - 1]
    const events = round ? db.select().from(roundEvents).where(eq(roundEvents.roundId, round.id)).orderBy(asc(roundEvents.date)).all() : []

    const contributorIds = db
      .select({ userId: records.userId, n: sql<number>`count(*)` })
      .from(records)
      .where(and(eq(records.stationId, s.id), sql`${records.partnerId} IS NULL`))
      .groupBy(records.userId)
      .orderBy(desc(sql`count(*)`))
      .limit(60)
      .all()
    const byId = usersById(deps, contributorIds.map((r) => r.userId))

    const stat = s.type === 'partner' ? partnerStats(deps).get(s.id) : undefined
    const linked = s.linkedStationId ? db.select().from(stations).where(eq(stations.id, s.linkedStationId)).get() : null

    return c.json({
      id: s.id,
      type: s.type,
      name: snap?.name || s.name,
      area: snap?.area || s.area,
      status: s.status,
      lat: s.lat,
      lng: s.lng,
      fertility: s.type === 'station' ? (fertilityByStation(deps).get(s.id) ?? 0) : 0,
      joined: bjMonth(s.createdAt),
      profile,
      blacklist: BLACKLIST,
      round: round
        ? {
            id: round.id,
            title: round.title,
            statusText: ROUND_STATUS_TEXT[round.status],
            events: events.map((e) => ({ type: e.type, date: e.date, text: e.text, photoUrl: e.photoUrl, pass: e.pass })),
          }
        : null,
      contributors: contributorIds.map((r) => userRef(byId.get(r.userId), viewer)),
      plots: s.plots ?? defaultPlots(),
      canEditPlots: !!viewer && s.type === 'station' && s.hostId === viewer.id,
      partner:
        s.type === 'partner'
          ? {
              category: s.category,
              deliveries: stat?.deliveries ?? 0,
              stdBuckets: stat?.stdBuckets ?? 0,
              consignSlots: s.consignSlots,
              benefits: s.benefits,
              linkedStation: linked ? { id: linked.id, name: linked.name } : null,
            }
          : null,
    })
  })

  // 「当季种植」：只有本站主理人（加入申请通过后接手这个站的人）能拆分、合并格子并填写作物，管理员也不能代改
  app.put('/api/stations/:id/plots', async (c) => {
    const user = requireUser(c)
    const s = db.select().from(stations).where(eq(stations.id, c.req.param('id'))).get()
    if (!s || s.type !== 'station') throw notFound('没有这个站')
    if (s.hostId !== user.id) throw forbidden('只有本站主理人能编辑田垄')
    const cell = z.number().int().min(0).max(GRID - 1)
    const span = z.number().int().min(1).max(GRID)
    const { plots } = await parseBody(
      c,
      z.object({
        plots: z.array(z.object({ row: cell, col: cell, rowSpan: span, colSpan: span, crop: z.string().trim().max(12, '作物名最多 12 个字') })).min(1).max(GRID * GRID),
      }),
    )
    const normalized = normalizePlots(plots)
    if (!normalized) throw bad('格子要正好铺满整块田，不能重叠或留空')
    db.update(stations).set({ plots: normalized }).where(eq(stations.id, s.id)).run()
    return c.json({ plots: normalized })
  })

  return app
}

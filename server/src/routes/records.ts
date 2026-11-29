import { and, eq, inArray, isNull } from 'drizzle-orm'
import { Hono } from 'hono'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { type AppEnv, type Deps, parseBody, requireUser } from '../context.js'
import { records, stations, users } from '../db/schema.js'
import { CONTAINERS } from '../lib/constants.js'
import { bad, bjDate, conflict, km, newId, notFound } from '../lib/util.js'
import { addLedger } from '../services/fertility.js'
import { requireHostOf, shortName } from '../services/view.js'

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const MAX_UPLOAD = 5 * 1024 * 1024
export const UPLOAD_URL = /^\/uploads\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/

export function recordRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db, env } = deps

  app.get('/api/records/options', (c) => {
    const lat = Number(c.req.query('lat'))
    const lng = Number(c.req.query('lng'))
    const here = c.req.query('lat') && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
    const list = db
      .select()
      .from(stations)
      .where(and(eq(stations.type, 'station'), inArray(stations.status, ['running', 'preparing'])))
      .all()
      .map((s) => ({ id: s.id, name: s.name, status: s.status, km: here ? km(here, s) : null }))
      .sort((a, b) => (a.km !== null && b.km !== null ? a.km - b.km : a.name.localeCompare(b.name, 'zh')))
    return c.json({ stations: list, containers: CONTAINERS })
  })

  app.post('/api/uploads', async (c) => {
    requireUser(c)
    const form = await c.req.parseBody().catch(() => null)
    const file = form?.file
    if (!(file instanceof File)) throw bad('请选择图片')
    const ext = IMAGE_TYPES[file.type]
    if (!ext) throw bad('只能上传 JPG、PNG、WebP 图片')
    if (file.size > MAX_UPLOAD) throw bad('图片不能超过 5 MB')
    const dir = path.join(env.dataDir, 'uploads')
    fs.mkdirSync(dir, { recursive: true })
    const name = `${newId()}.${ext}`
    fs.writeFileSync(path.join(dir, name), Buffer.from(await file.arrayBuffer()))
    return c.json({ url: `/uploads/${name}` })
  })

  app.post('/api/records', async (c) => {
    const user = requireUser(c)
    const body = await parseBody(
      c,
      z.object({
        stationId: z.string(),
        containerKey: z.enum(['small', 'bucket', 'basket']),
        count: z.number().int().min(1, '个数至少为 1').max(99, '个数最多 99'),
        photos: z.array(z.string().regex(UPLOAD_URL, '照片地址不对')).max(3, '照片最多 3 张').default([]),
      }),
    )
    const station = db.select().from(stations).where(eq(stations.id, body.stationId)).get()
    if (!station || station.type !== 'station') throw bad('请选择堆肥站')
    if (station.status === 'paused') throw bad('这个站暂停接收了')

    const now = deps.now()
    const date = bjDate(now)
    const container = CONTAINERS.find((x) => x.key === body.containerKey)!
    const stdBuckets = container.factor * body.count
    const id = newId('rec_')

    // 同人同站同日只计一次：靠唯一索引拦截，并发提交也只有一条成功
    const created = db.transaction((tx) => {
      const res = tx
        .insert(records)
        .values({ id, userId: user.id, stationId: station.id, containerKey: body.containerKey, count: body.count, stdBuckets, photos: body.photos, date, createdAt: now })
        .onConflictDoNothing()
        .run()
      if (res.changes === 0) return false
      addLedger(tx, {
        userId: user.id,
        amount: 1,
        source: 'delivery',
        refId: id,
        stationId: station.id,
        text: `投递 ${container.name}×${body.count}`,
        date,
        createdAt: now,
      })
      // 第一次投递的站成为常驻站
      tx.update(users).set({ stationId: station.id }).where(and(eq(users.id, user.id), isNull(users.stationId))).run()
      return true
    })
    if (!created) throw conflict('already_recorded', '今天这一站已经记过了')
    return c.json({ id, fertility: 1, stdBuckets, stationName: shortName(station.name) })
  })

  app.post('/api/records/:id/confirm', (c) => {
    const user = requireUser(c)
    const rec = db.select().from(records).where(eq(records.id, c.req.param('id'))).get()
    if (!rec) throw notFound('没有这条记录')
    requireHostOf(deps, user, rec.stationId)
    db.update(records).set({ confirmedBy: user.id, confirmedAt: deps.now() }).where(and(eq(records.id, rec.id), isNull(records.confirmedAt))).run()
    return c.json({ ok: true })
  })

  return app
}

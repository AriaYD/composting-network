import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Deps, type User, parseBody, requireUser } from '../context.js'
import { settings, stations, users } from '../db/schema.js'
import { bjMonth, forbidden, maskPhone, notFound } from '../lib/util.js'
import { profileData } from '../services/fertility.js'
import { avatarOf, canSee, hostedPlaces, shortName } from '../services/view.js'

export function riceRate(deps: Deps) {
  const row = deps.db.select().from(settings).where(eq(settings.key, 'rice_rate')).get()
  const n = Number(row?.value)
  return Number.isInteger(n) && n > 0 ? n : 50
}

export function meRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db, env } = deps

  const meView = (user: User | null) => {
    const config = {
      demoMode: env.demoMode,
      riceRate: riceRate(deps),
      riceEnabled: !!env.rice.paymentKey && !!env.rice.pointId,
      mapTileUrl: env.mapTileUrl,
    }
    if (!user) return { user: null, config }
    const hosted = hostedPlaces(deps, user.id)
    const station = user.stationId ? db.select().from(stations).where(eq(stations.id, user.stationId)).get() : null
    return {
      user: {
        id: user.id,
        nickname: user.nickname,
        ...avatarOf(user.nickname),
        role: user.role,
        title: user.title,
        visibility: user.visibility,
        phone: maskPhone(user.phone),
        hasPhone: !!user.phone,
        stationId: user.stationId,
        stationName: station?.name ?? '',
        hostStationIds: hosted.filter((s) => s.type === 'station').map((s) => s.id),
        partnerIds: hosted.filter((s) => s.type === 'partner').map((s) => s.id),
        partners: hosted.filter((s) => s.type === 'partner').map((s) => ({ id: s.id, name: s.name })),
        nfcBound: user.nfcBound,
        joined: bjMonth(user.createdAt),
      },
      config,
    }
  }

  app.get('/api/me', (c) => c.json(meView(c.get('user'))))

  app.patch('/api/me', async (c) => {
    const user = requireUser(c)
    const body = await parseBody(
      c,
      z.object({
        nickname: z.string().trim().min(1, '称呼不能为空').max(20, '称呼最多 20 个字').optional(),
        visibility: z.enum(['public', 'station', 'anonymous']).optional(),
        phone: z.string().regex(/^\d{11}$/, '请输入 11 位手机号').optional(),
        nfcBound: z.boolean().optional(),
      }),
    )
    if (Object.keys(body).length) db.update(users).set(body).where(eq(users.id, user.id)).run()
    return c.json(meView(db.select().from(users).where(eq(users.id, user.id)).get()!))
  })

  app.post('/api/demo/role', async (c) => {
    const user = requireUser(c)
    if (!env.demoMode) throw forbidden('演示模式未开启')
    const { role } = await parseBody(c, z.object({ role: z.enum(['member', 'host', 'expert', 'admin']) }))
    db.update(users).set({ role }).where(eq(users.id, user.id)).run()
    return c.json(meView({ ...user, role }))
  })

  const pageOpts = (c: { req: { query: (k: string) => string | undefined } }) => ({
    limit: Math.min(Math.max(Number(c.req.query('limit')) || 50, 1), 200),
    before: Number(c.req.query('before')) || undefined,
  })

  app.get('/api/me/overview', (c) => c.json(profileData(deps, requireUser(c), pageOpts(c))))

  app.get('/api/users/:id', (c) => {
    const target = db.select().from(users).where(eq(users.id, c.req.param('id'))).get()
    if (!target || !canSee(target, c.get('user'))) throw notFound('这位邻居的主页不公开')
    const station = target.stationId ? db.select().from(stations).where(eq(stations.id, target.stationId)).get() : null
    return c.json({
      user: {
        id: target.id,
        name: target.nickname,
        ...avatarOf(target.nickname),
        role: target.role,
        title: target.title,
        stationName: station ? shortName(station.name) : '',
        joined: bjMonth(target.createdAt),
      },
      ...profileData(deps, target, pageOpts(c)),
    })
  })

  return app
}

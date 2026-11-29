import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import fs from 'node:fs'
import path from 'node:path'
import { loadSession } from './auth/session.js'
import type { AppEnv, Deps } from './context.js'
import { HttpError } from './lib/util.js'
import { createMockProviders } from './mock/providers.js'
import { adminRoutes } from './routes/admin.js'
import { authRoutes } from './routes/auth.js'
import { communityRoutes } from './routes/community.js'
import { feedRoutes } from './routes/feed.js'
import { mapRoutes } from './routes/map.js'
import { meRoutes } from './routes/me.js'
import { profileRoutes } from './routes/profiles.js'
import { recordRoutes } from './routes/records.js'
import { riceRoutes } from './routes/rice.js'
import { workbenchRoutes } from './routes/workbench.js'

export function createApp(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { env } = deps
  const origin = new URL(env.publicBaseUrl).origin

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code, message: err.message }, err.status)
    console.error(err)
    return c.json({ error: 'internal', message: '服务器出错了，请稍后再试' }, 500)
  })

  if (!process.env.VITEST) {
    app.use('*', async (c, next) => {
      const t = Date.now()
      await next()
      const p = c.req.path
      if (p.startsWith('/api') || p.startsWith('/auth') || p.startsWith('/exchange')) console.log(`${c.req.method} ${p} ${c.res.status} ${Date.now() - t}ms`)
    })
  }

  // 模拟的第三方服务不带本站会话，放在会话中间件之前
  const mock = env.mockProviders ? createMockProviders(deps) : null
  if (mock) {
    // 只开放确实在用模拟的那个服务
    if (!env.semi.mock) app.all('/mock/semi/*', (c) => c.notFound())
    if (!env.rice.mock) app.all('/mock/rice/*', (c) => c.notFound())
    app.route('/', mock.app)
  }

  app.use('*', async (c, next) => {
    // 修改类请求必须同源，防跨站伪造
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const from = c.req.header('Origin')
      if (from && from !== origin) return c.json({ error: 'forbidden', message: '来源不允许' }, 403)
    }
    const s = loadSession(c, deps)
    c.set('user', s?.user ?? null)
    c.set('sid', s?.sid ?? null)
    await next()
  })

  app.get('/api/health', (c) => c.json({ ok: true }))

  for (const routes of [authRoutes, meRoutes, mapRoutes, recordRoutes, profileRoutes, feedRoutes, communityRoutes, workbenchRoutes, adminRoutes, riceRoutes]) {
    app.route('/', routes(deps))
  }

  app.all('/api/*', (c) => c.json({ error: 'not_found', message: '没有这个接口' }, 404))

  // 上传的图片：文件名只可能是随机 ID + 固定扩展名
  app.get('/uploads/:name', (c) => {
    const name = c.req.param('name')
    const m = /^[A-Za-z0-9_-]+\.(jpg|png|webp)$/.exec(name)
    const file = path.join(env.dataDir, 'uploads', name)
    if (!m || !fs.existsSync(file)) return c.notFound()
    const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[m[1] as 'jpg']
    return c.body(fs.readFileSync(file), 200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' })
  })

  // 生产环境由服务端托管前端构建产物，前端路由回退到 index.html
  const index = path.join(env.webDist, 'index.html')
  if (fs.existsSync(index)) {
    app.use('*', serveStatic({ root: path.relative(process.cwd(), env.webDist) || '.' }))
    app.get('*', (c) => c.html(fs.readFileSync(index, 'utf8')))
  }

  return { app, mock: mock?.control ?? null }
}

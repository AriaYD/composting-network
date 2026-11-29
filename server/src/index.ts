import { serve } from '@hono/node-server'
import { sql } from 'drizzle-orm'
import path from 'node:path'
import { createApp } from './app.js'
import type { Deps } from './context.js'
import { openDb } from './db/index.js'
import { seed } from './db/seed.js'
import { users } from './db/schema.js'
import { loadEnv } from './env.js'
import { startExchangePoller } from './services/exchange.js'

const env = loadEnv()
const db = openDb(path.join(env.dataDir, 'app.db'))
const deps: Deps = { db, env, fetch: (...args) => fetch(...args), now: () => Date.now() }

// 空库首次启动时导入示例数据
if (Number(db.select({ c: sql<number>`count(*)` }).from(users).get()?.c ?? 0) === 0) {
  seed(deps)
  console.log('已导入示例数据')
}

if (!env.semi.clientId || !env.semi.clientSecret) {
  console.warn('未配置 SEMI_CLIENT_ID / SEMI_CLIENT_SECRET，登录不可用。本机调试可设置 MOCK_PROVIDERS=1')
}

const { app } = createApp(deps)
startExchangePoller(deps)

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`孢子堆肥网络 服务已启动：http://localhost:${info.port}${[env.semi.mock && '模拟 Semi', env.rice.mock && '模拟稻米'].filter(Boolean).map((x) => `（${x}）`).join('')}`)
})

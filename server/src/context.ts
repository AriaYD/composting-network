import type { Context } from 'hono'
import type { z } from 'zod'
import type { DB } from './db/index.js'
import type { users } from './db/schema.js'
import type { Env } from './env.js'
import { HttpError, bad, forbidden } from './lib/util.js'

export type User = typeof users.$inferSelect
export type Role = User['role']

export type Deps = {
  db: DB
  env: Env
  /** 外部调用统一走这里，测试时替换成模拟实现 */
  fetch: typeof fetch
  now: () => number
}

export type AppEnv = { Variables: { user: User | null; sid: string | null } }
export type Ctx = Context<AppEnv>

export function requireUser(c: Ctx): User {
  const user = c.get('user')
  if (!user) throw new HttpError(401, 'unauthorized', '请先登录')
  return user
}

export function requireRole(c: Ctx, ...roles: Role[]): User {
  const user = requireUser(c)
  if (!roles.includes(user.role)) throw forbidden()
  return user
}

export async function parseBody<S extends z.ZodTypeAny>(c: Ctx, schema: S): Promise<z.infer<S>> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    throw bad('请求格式不对')
  }
  const r = schema.safeParse(raw)
  if (!r.success) {
    const issue = r.error.issues[0]
    throw bad(issue?.message && !/^(Required|Invalid|Expected)/.test(issue.message) ? issue.message : `参数不对：${issue?.path.join('.') ?? ''}`)
  }
  return r.data
}

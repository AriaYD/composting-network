import { eq, lt } from 'drizzle-orm'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Ctx, Deps, User } from '../context.js'
import { sessions, users } from '../db/schema.js'
import { randomToken, sha256 } from '../lib/util.js'

const DAY = 24 * 3600 * 1000
const TTL = 90 * DAY
const RENEW_BELOW = 60 * DAY
export const SESSION_COOKIE = 'sid'

function writeCookie(c: Ctx, deps: Deps, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: deps.env.publicBaseUrl.startsWith('https://'),
    path: '/',
    maxAge: TTL / 1000,
  })
}

export function createSession(c: Ctx, deps: Deps, userId: string) {
  const token = randomToken()
  const now = deps.now()
  deps.db.insert(sessions).values({ id: sha256(token), userId, createdAt: now, expiresAt: now + TTL }).run()
  deps.db.delete(sessions).where(lt(sessions.expiresAt, now)).run()
  writeCookie(c, deps, token)
}

/** 读取会话；剩余有效期不足 60 天时自动续到 90 天 */
export function loadSession(c: Ctx, deps: Deps): { user: User; sid: string } | null {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return null
  const sid = sha256(token)
  const now = deps.now()
  const row = deps.db.select().from(sessions).where(eq(sessions.id, sid)).get()
  if (!row || row.expiresAt <= now) return null
  const user = deps.db.select().from(users).where(eq(users.id, row.userId)).get()
  if (!user) return null
  if (row.expiresAt - now < RENEW_BELOW) {
    deps.db.update(sessions).set({ expiresAt: now + TTL }).where(eq(sessions.id, sid)).run()
    writeCookie(c, deps, token)
  }
  return { user, sid }
}

export function destroySession(c: Ctx, deps: Deps) {
  const sid = c.get('sid')
  if (sid) deps.db.delete(sessions).where(eq(sessions.id, sid)).run()
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

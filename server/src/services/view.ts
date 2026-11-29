import { and, eq, inArray } from 'drizzle-orm'
import type { Deps, User } from '../context.js'
import { stations, users } from '../db/schema.js'
import { AVATAR_COLORS } from '../lib/constants.js'
import { forbidden } from '../lib/util.js'

export type UserRef = { id: string | null; name: string; avatar: string; color: string }

export function avatarOf(name: string) {
  const ch = name.replace('示例·', '').slice(0, 1) || '邻'
  return { avatar: ch, color: AVATAR_COLORS[ch.charCodeAt(0) % AVATAR_COLORS.length] }
}

const NEIGHBOR: UserRef = { id: null, name: '一位邻居', avatar: '邻', color: '#A9B0A4' }

/** 访问者能否看到这个人的名字并打开主页 */
export function canSee(target: User, viewer: User | null) {
  if (viewer && (viewer.id === target.id || viewer.role === 'admin')) return true
  if (target.visibility === 'public') return true
  if (target.visibility === 'station') return !!viewer && !!target.stationId && viewer.stationId === target.stationId
  return false
}

export function userRef(target: User | undefined | null, viewer: User | null): UserRef {
  if (!target || !canSee(target, viewer)) return NEIGHBOR
  return { id: target.id, name: target.nickname, ...avatarOf(target.nickname) }
}

export function usersById(deps: Deps, ids: (string | null | undefined)[]) {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))]
  const rows = uniq.length ? deps.db.select().from(users).where(inArray(users.id, uniq)).all() : []
  return new Map(rows.map((u) => [u.id, u]))
}

/** 用户主理的站点和商户 */
export function hostedPlaces(deps: Deps, userId: string) {
  return deps.db.select().from(stations).where(eq(stations.hostId, userId)).all()
}

export function isHostOf(deps: Deps, user: User, stationId: string) {
  if (user.role === 'admin') return true
  return !!deps.db
    .select({ id: stations.id })
    .from(stations)
    .where(and(eq(stations.id, stationId), eq(stations.hostId, user.id)))
    .get()
}

export function requireHostOf(deps: Deps, user: User, stationId: string) {
  if (!isHostOf(deps, user, stationId)) throw forbidden('只能管理自己主理的站')
}

export const shortName = (name: string) => name.replace('示例·', '')

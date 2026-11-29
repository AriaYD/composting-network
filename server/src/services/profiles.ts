import { asc, eq } from 'drizzle-orm'
import type { Deps } from '../context.js'
import { type ProfileSnapshot, stationImages, stationProfiles, stations } from '../db/schema.js'

type Station = typeof stations.$inferSelect
type Profile = typeof stationProfiles.$inferSelect

export function imagesOf(deps: Deps, stationId: string) {
  return deps.db
    .select()
    .from(stationImages)
    .where(eq(stationImages.stationId, stationId))
    .orderBy(asc(stationImages.sort))
    .all()
}

/** 当前草稿的完整内容（也是提交通过后写入前台快照的内容） */
export function draftSnapshot(deps: Deps, station: Station, prof: Profile | undefined): ProfileSnapshot {
  return {
    name: prof?.name || station.name,
    area: prof?.area || station.area,
    oneLine: prof?.oneLine ?? '',
    intro: prof?.intro ?? '',
    tags: prof?.tags ?? [],
    address: prof?.address ?? '',
    contact: prof?.contact ?? '',
    guide: prof?.guide ?? [],
    warning: prof?.warning ?? '',
    openHours: prof?.openHours ?? '',
    extraReject: prof?.extraReject ?? '',
    images: imagesOf(deps, station.id).map((i) => ({ id: i.id, url: i.url, caption: i.caption, isCover: i.isCover })),
  }
}

/** 必填六项：站名、区域、一句话介绍、封面、到达指引、开放时间 */
export function completeness(snap: ProfileSnapshot) {
  const checks: [boolean, string][] = [
    [!!snap.name.trim(), '缺站名'],
    [!!snap.area.trim(), '缺所在区域'],
    [!!snap.oneLine.trim(), '缺一句话介绍'],
    [snap.images.some((i) => i.isCover), '缺封面图'],
    [snap.guide.some((g) => g.trim()), '缺到达指引'],
    [!!snap.openHours.trim(), '缺开放时间'],
  ]
  const missing = checks.filter(([ok]) => !ok).map(([, label]) => label)
  return { completeness: Math.round(((checks.length - missing.length) / checks.length) * 100), missing }
}

export function ensureProfile(deps: Deps, station: Station) {
  const existing = deps.db.select().from(stationProfiles).where(eq(stationProfiles.stationId, station.id)).get()
  if (existing) return existing
  deps.db.insert(stationProfiles).values({ stationId: station.id, name: station.name, area: station.area }).run()
  return deps.db.select().from(stationProfiles).where(eq(stationProfiles.stationId, station.id)).get()!
}

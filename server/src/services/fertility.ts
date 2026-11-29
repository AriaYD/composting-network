import { and, desc, eq, lt, notInArray, sql } from 'drizzle-orm'
import type { Deps, User } from '../context.js'
import { answers, fertilityLedger, records, rounds, stations, taskClaims, testRequests, users } from '../db/schema.js'
import { SOLAR_TERMS } from '../lib/constants.js'
import { bjDate } from '../lib/util.js'
import { shortName } from './view.js'

// 稻米兑入和兑出都单列，不影响荣誉榜、站点肥力和热力图
const RANKED = notInArray(fertilityLedger.source, ['exchange', 'redeem'])

/** 可用肥力：全部流水之和 */
export function fertilityBalance(db: Pick<Deps['db'], 'select'>, userId: string) {
  return Number(db.select({ v: sql<number>`coalesce(sum(${fertilityLedger.amount}), 0)` }).from(fertilityLedger).where(eq(fertilityLedger.userId, userId)).get()?.v ?? 0)
}

/** 每个用户的排行肥力（不含兑换） */
export function rankedFertilityByUser(deps: Deps) {
  const rows = deps.db
    .select({ userId: fertilityLedger.userId, total: sql<number>`coalesce(sum(${fertilityLedger.amount}), 0)` })
    .from(fertilityLedger)
    .where(RANKED)
    .groupBy(fertilityLedger.userId)
    .all()
  return new Map(rows.map((r) => [r.userId, Number(r.total)]))
}

/** 每个站的肥力 = 常驻该站成员的排行肥力之和 */
export function fertilityByStation(deps: Deps) {
  const rows = deps.db
    .select({ stationId: users.stationId, total: sql<number>`coalesce(sum(${fertilityLedger.amount}), 0)` })
    .from(fertilityLedger)
    .innerJoin(users, eq(users.id, fertilityLedger.userId))
    .where(RANKED)
    .groupBy(users.stationId)
    .all()
  return new Map(rows.filter((r) => r.stationId).map((r) => [r.stationId as string, Number(r.total)]))
}

/** 商户肥力 = 商户名下投递的标准桶之和 */
export function partnerStats(deps: Deps) {
  const rows = deps.db
    .select({
      partnerId: records.partnerId,
      deliveries: sql<number>`count(*)`,
      stdBuckets: sql<number>`coalesce(sum(${records.stdBuckets}), 0)`,
    })
    .from(records)
    .where(sql`${records.partnerId} IS NOT NULL`)
    .groupBy(records.partnerId)
    .all()
  return new Map(rows.map((r) => [r.partnerId as string, { deliveries: Number(r.deliveries), stdBuckets: Number(r.stdBuckets) }]))
}

export function tierOf(ranked: number) {
  return ranked >= 50 ? '成荫' : ranked >= 10 ? '扎根' : '萌芽'
}

/** 最近连续有投递的周数（本周还没投不打断） */
function streakWeeks(dates: string[], today: string) {
  const weekOf = (d: string) => Math.floor((Date.parse(`${d}T00:00:00Z`) / 86400000 + 3) / 7)
  const weeks = new Set(dates.map(weekOf))
  let w = weekOf(today)
  if (!weeks.has(w)) w -= 1
  let n = 0
  while (weeks.has(w)) {
    n += 1
    w -= 1
  }
  return n
}

export function nextSolarTerm(today: string) {
  const t = SOLAR_TERMS.find(([d]) => d >= today)
  return t ? `${t[1]} ${Number(t[0].slice(5, 7))}月${Number(t[0].slice(8, 10))}日` : ''
}

export function profileData(deps: Deps, user: User, opts: { limit: number; before?: number }) {
  const { db } = deps
  const today = bjDate(deps.now())
  const sum = (where: ReturnType<typeof and>) =>
    Number(
      db
        .select({ v: sql<number>`coalesce(sum(${fertilityLedger.amount}), 0)` })
        .from(fertilityLedger)
        .where(where)
        .get()?.v ?? 0,
    )
  const total = sum(eq(fertilityLedger.userId, user.id))
  const ranked = sum(and(eq(fertilityLedger.userId, user.id), RANKED))

  const deliveryDates = db
    .select({ date: records.date })
    .from(records)
    .where(and(eq(records.userId, user.id), sql`${records.partnerId} IS NULL`))
    .all()
    .map((r) => r.date)
  const deliveries = deliveryDates.length
  const count = (q: { c: number } | undefined) => Number(q?.c ?? 0)
  const labors = count(
    db
      .select({ c: sql<number>`count(*)` })
      .from(taskClaims)
      .where(and(eq(taskClaims.userId, user.id), eq(taskClaims.status, 'confirmed')))
      .get(),
  )
  const answerCount = count(db.select({ c: sql<number>`count(*)` }).from(answers).where(eq(answers.userId, user.id)).get())
  const endorsed = count(
    db
      .select({ c: sql<number>`count(*)` })
      .from(answers)
      .where(and(eq(answers.userId, user.id), eq(answers.endorsed, true)))
      .get(),
  )
  const tests = count(
    db
      .select({ c: sql<number>`count(*)` })
      .from(testRequests)
      .where(and(eq(testRequests.testedBy, user.id), eq(testRequests.status, 'done')))
      .get(),
  )
  const termDates = new Set(SOLAR_TERMS.map(([d]) => d))
  const termDays = deliveryDates.filter((d) => termDates.has(d)).length
  const harvest =
    user.stationId && deliveries > 0
      ? count(
          db
            .select({ c: sql<number>`count(*)` })
            .from(rounds)
            .where(and(eq(rounds.stationId, user.stationId), sql`${rounds.status} IN ('harvesting','done')`))
            .get(),
        )
      : 0
  const weeks = streakWeeks(deliveryDates, today)
  const isHost = user.role === 'host' || user.role === 'admin' ? 1 : 0

  const badge = (id: string, name: string, icon: string, rule: string, current: number, target: number) => ({
    id,
    name,
    icon,
    rule,
    current: Math.min(current, target),
    target,
    earned: current >= target,
  })
  const badges = [
    badge('b_first', '初投', 'eco', '完成第一次投递', deliveries, 1),
    badge('b_10', '十投', 'star', '累计投递 10 次', deliveries, 10),
    badge('b_50', '五十投', 'workspace_premium', '累计投递 50 次', deliveries, 50),
    badge('b_weeks', '连投四周', 'calendar_month', '连续四周都有投递', weeks, 4),
    badge('b_labor', '劳作五次', 'handyman', '公告任务被确认 5 次', labors, 5),
    badge('b_expert', '专家认可', 'verified', '回答获得专家认可', endorsed, 1),
    badge('b_term', '节气限定', 'wb_sunny', `节气当天参与（下一节气：${nextSolarTerm(today)}）`, termDays, 1),
    badge('b_harvest', '同轮收获', 'agriculture', '所在轮次完成收获时在名单中', harvest, 1),
    badge('b_host', '主理人', 'home_work', '成为站点主理人', isHost, 1),
    badge('b_tester', '检测员', 'science', '完成一次轮次检测', tests, 1),
  ]

  const since = bjDate(deps.now() - 371 * 86400000)
  const heatmap = db
    .select({ date: fertilityLedger.date, value: sql<number>`sum(${fertilityLedger.amount})` })
    .from(fertilityLedger)
    .where(and(eq(fertilityLedger.userId, user.id), RANKED, sql`${fertilityLedger.date} >= ${since}`))
    .groupBy(fertilityLedger.date)
    .all()
    .map((r) => ({ date: r.date, value: Number(r.value) }))
    .filter((r) => r.value > 0)

  const rows = db
    .select({ l: fertilityLedger, stationName: stations.name })
    .from(fertilityLedger)
    .leftJoin(stations, eq(stations.id, fertilityLedger.stationId))
    .where(and(eq(fertilityLedger.userId, user.id), opts.before ? lt(fertilityLedger.createdAt, opts.before) : undefined))
    .orderBy(desc(fertilityLedger.createdAt))
    .limit(opts.limit + 1)
    .all()
  const page = rows.slice(0, opts.limit)

  return {
    stats: { fertility: total, deliveries, labors, answers: answerCount },
    tier: tierOf(ranked),
    heatmap,
    badges,
    records: page.map(({ l, stationName }) => ({
      id: l.id,
      date: l.date,
      text: l.text,
      station: stationName ? shortName(stationName) : '',
      amount: l.amount,
      source: l.source,
    })),
    nextBefore: rows.length > opts.limit ? page[page.length - 1].l.createdAt : null,
  }
}

/** 写一条肥力流水；同一来源重复写入时返回 false */
export function addLedger(
  db: Deps['db'] | Parameters<Parameters<Deps['db']['transaction']>[0]>[0],
  row: Omit<typeof fertilityLedger.$inferInsert, 'id'> & { id?: string },
) {
  const res = db
    .insert(fertilityLedger)
    .values({ id: row.id ?? `l_${row.source}_${row.refId}`, ...row })
    .onConflictDoNothing()
    .run()
  return res.changes > 0
}

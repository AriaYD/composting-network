import { and, desc, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Deps, type User, parseBody, requireRole, requireUser } from '../context.js'
import { activitySignups, feedActivities, newsLikes, newsPosts, ricePublications } from '../db/schema.js'
import { NEWS_TAGS } from '../lib/constants.js'
import { bjDate, newId, notFound } from '../lib/util.js'
import { userRef, usersById } from '../services/view.js'
import { UPLOAD_URL } from './records.js'

export function ricePostOf(deps: Deps, type: 'activity' | 'task' | 'news', id: string) {
  const row = deps.db
    .select()
    .from(ricePublications)
    .where(and(eq(ricePublications.targetType, type), eq(ricePublications.targetId, id), eq(ricePublications.status, 'published')))
    .get()
  return row ? { postUrl: row.postUrl } : null
}

export function feedRoutes(deps: Deps) {
  const app = new Hono<AppEnv>()
  const { db } = deps

  const activityView = (a: typeof feedActivities.$inferSelect, viewer: User | null) => {
    const signups = Number(db.select({ c: sql<number>`count(*)` }).from(activitySignups).where(eq(activitySignups.activityId, a.id)).get()?.c ?? 0)
    const signed =
      !!viewer &&
      !!db
        .select()
        .from(activitySignups)
        .where(and(eq(activitySignups.activityId, a.id), eq(activitySignups.userId, viewer.id)))
        .get()
    return { id: a.id, title: a.title, place: a.place, date: a.date, timeText: a.timeText, description: a.description, signups, signed, rice: ricePostOf(deps, 'activity', a.id) }
  }

  app.get('/api/feed/activities', (c) => {
    const today = bjDate(deps.now())
    const all = db.select().from(feedActivities).all()
    // 未过期的按日期从近到远，已过期的排在后面
    all.sort((a, b) => {
      const pa = a.date < today, pb = b.date < today
      if (pa !== pb) return pa ? 1 : -1
      return pa ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    })
    return c.json({ items: all.map((a) => activityView(a, c.get('user'))) })
  })

  const getActivity = (id: string) => {
    const a = db.select().from(feedActivities).where(eq(feedActivities.id, id)).get()
    if (!a) throw notFound('没有这个活动')
    return a
  }

  app.get('/api/feed/activities/:id', (c) => c.json(activityView(getActivity(c.req.param('id')), c.get('user'))))

  app.post('/api/feed/activities', async (c) => {
    const user = requireRole(c, 'admin')
    const body = await parseBody(
      c,
      z.object({
        title: z.string().trim().min(1, '请填写活动标题').max(60),
        place: z.string().trim().max(60).default(''),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '请选择日期'),
        timeText: z.string().trim().max(40).default(''),
        description: z.string().trim().max(500).default(''),
      }),
    )
    const id = newId('act_')
    db.insert(feedActivities).values({ id, ...body, createdBy: user.id, createdAt: deps.now() }).run()
    return c.json(activityView(getActivity(id), user))
  })

  app.post('/api/feed/activities/:id/signup', (c) => {
    const user = requireUser(c)
    const a = getActivity(c.req.param('id'))
    db.insert(activitySignups).values({ activityId: a.id, userId: user.id, createdAt: deps.now() }).onConflictDoNothing().run()
    const v = activityView(a, user)
    return c.json({ signed: v.signed, signups: v.signups })
  })

  app.delete('/api/feed/activities/:id/signup', (c) => {
    const user = requireUser(c)
    const a = getActivity(c.req.param('id'))
    db.delete(activitySignups)
      .where(and(eq(activitySignups.activityId, a.id), eq(activitySignups.userId, user.id)))
      .run()
    const v = activityView(a, user)
    return c.json({ signed: v.signed, signups: v.signups })
  })

  const newsView = (p: typeof newsPosts.$inferSelect, viewer: User | null, authors: Map<string, User>) => ({
    id: p.id,
    title: p.title,
    summary: p.summary,
    tag: p.tag,
    coverUrl: p.coverUrl,
    coverCaption: p.coverCaption,
    coverTone: p.coverTone,
    author: userRef(p.authorId ? authors.get(p.authorId) : null, viewer),
    date: bjDate(p.createdAt),
    views: p.views,
  })

  app.get('/api/news', (c) => {
    const rows = db.select().from(newsPosts).orderBy(desc(newsPosts.createdAt)).all()
    const authors = usersById(deps, rows.map((r) => r.authorId))
    return c.json({ items: rows.map((p) => newsView(p, c.get('user'), authors)) })
  })

  const likeState = (postId: string, base: number, viewer: User | null) => ({
    likes: base + Number(db.select({ c: sql<number>`count(*)` }).from(newsLikes).where(eq(newsLikes.postId, postId)).get()?.c ?? 0),
    liked:
      !!viewer &&
      !!db
        .select()
        .from(newsLikes)
        .where(and(eq(newsLikes.postId, postId), eq(newsLikes.userId, viewer.id)))
        .get(),
  })

  app.get('/api/news/:id', (c) => {
    const id = c.req.param('id')
    db.update(newsPosts).set({ views: sql`${newsPosts.views} + 1` }).where(eq(newsPosts.id, id)).run()
    const p = db.select().from(newsPosts).where(eq(newsPosts.id, id)).get()
    if (!p) throw notFound('没有这篇近况')
    const viewer = c.get('user')
    return c.json({ ...newsView(p, viewer, usersById(deps, [p.authorId])), body: p.body, ...likeState(p.id, p.likesBase, viewer), rice: ricePostOf(deps, 'news', p.id) })
  })

  app.post('/api/news', async (c) => {
    const user = requireRole(c, 'admin')
    const img = z.string().regex(UPLOAD_URL, '图片地址不对')
    const body = await parseBody(
      c,
      z.object({
        title: z.string().trim().min(1, '请填写标题').max(60),
        summary: z.string().trim().max(200).default(''),
        tag: z.enum(NEWS_TAGS as [string, ...string[]]),
        coverUrl: img.or(z.literal('')).default(''),
        coverCaption: z.string().trim().max(40).default(''),
        body: z
          .array(z.union([z.object({ type: z.literal('p'), text: z.string().trim().min(1).max(2000) }), z.object({ type: z.literal('img'), url: img, caption: z.string().trim().max(40) })]))
          .min(1, '请填写正文')
          .max(40),
      }),
    )
    const id = newId('news_')
    const count = Number(db.select({ c: sql<number>`count(*)` }).from(newsPosts).get()?.c ?? 0)
    db.insert(newsPosts).values({ id, ...body, coverTone: count % 5, authorId: user.id, createdAt: deps.now() }).run()
    return c.json({ id })
  })

  app.post('/api/news/:id/like', (c) => {
    const user = requireUser(c)
    const p = db.select().from(newsPosts).where(eq(newsPosts.id, c.req.param('id'))).get()
    if (!p) throw notFound('没有这篇近况')
    const res = db.insert(newsLikes).values({ postId: p.id, userId: user.id }).onConflictDoNothing().run()
    if (res.changes === 0)
      db.delete(newsLikes)
        .where(and(eq(newsLikes.postId, p.id), eq(newsLikes.userId, user.id)))
        .run()
    return c.json(likeState(p.id, p.likesBase, user))
  })

  return app
}

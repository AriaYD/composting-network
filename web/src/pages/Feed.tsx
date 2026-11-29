import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { type Activity, ActivityCard } from '../components/ActivityCard'
import { Shell } from '../components/Shell'
import { Empty, Icon } from '../components/ui'
import { api } from '../lib/api'
import { useMe } from '../lib/auth'
import type { UserRef } from '../lib/types'
import './feed.css'

export type NewsItem = {
  id: string
  title: string
  summary: string
  tag: string
  coverUrl: string
  coverCaption: string
  coverTone: number
  author: UserRef
  date: string
  views: number
}

export const TONES = ['#5f7a52,#2E4B34', '#c69a52,#8a6a14', '#b4653a,#7a4022', '#6f8fa0,#3f5f6f', '#9bb08f,#5f7a52']
export const toneBg = (tone: number) => `linear-gradient(135deg,${TONES[((tone % 5) + 5) % 5]})`

const TABS = [
  { k: 'act', name: '活动' },
  { k: 'news', name: '最新近况' },
] as const

/** 设计稿 WebFeed.dc.html */
export default function Feed() {
  const { me } = useMe()
  const [params, setParams] = useSearchParams()
  const isAct = params.get('tab') !== 'news'
  const tab = isAct ? 'act' : 'news'

  const acts = useQuery({ queryKey: ['activities'], queryFn: () => api.get<{ items: Activity[] }>('/api/feed/activities'), enabled: isAct })
  const news = useQuery({ queryKey: ['news'], queryFn: () => api.get<{ items: NewsItem[] }>('/api/news'), enabled: !isAct })

  return (
    <Shell page="feed">
      <main className="wrap">
        <div className="phead">
          <h1 className="h1">动态</h1>
          <div className="seg" role="tablist">
            {TABS.map((t) => (
              <button key={t.k} className={t.k === tab ? 'on' : ''} role="tab" aria-selected={t.k === tab} onClick={() => setParams(t.k === 'news' ? { tab: 'news' } : {})}>
                {t.name}
              </button>
            ))}
          </div>
          {me?.role === 'admin' && (
            <Link className="btn bg pub" to={isAct ? '/feed/activities/new' : '/feed/news/new'}>
              <Icon name="edit_square" />
              {isAct ? '发布活动' : '写近况'}
            </Link>
          )}
        </div>
        {isAct ? (
          <>
            <div className="grid2">
              {(acts.data?.items ?? []).map((a) => (
                <ActivityCard key={a.id} a={a} />
              ))}
            </div>
            {acts.isError && <Empty>活动加载失败</Empty>}
            {acts.isSuccess && acts.data.items.length === 0 && <Empty>还没有活动</Empty>}
          </>
        ) : (
          <>
            <div className="news">
              {(news.data?.items ?? []).map((n, i) => (
                <Link key={n.id} className={i === 0 ? 'nc feat' : 'nc'} to={`/feed/news/${n.id}`}>
                  <div className="cv" style={{ background: n.coverUrl ? `url("${n.coverUrl}") center / cover no-repeat` : toneBg(n.coverTone) }}>
                    {n.coverUrl ? null : n.coverCaption}
                  </div>
                  <div className="bd">
                    <span className="tag t-o">{n.tag}</span>
                    <div className="t">{n.title}</div>
                    <p>{n.summary}</p>
                    <div className="mu" style={{ marginTop: 10 }}>
                      管理员·{n.author.name} · {n.date} · {n.views} 阅读
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            {news.isError && <Empty>近况加载失败</Empty>}
            {news.isSuccess && news.data.items.length === 0 && <Empty>还没有近况</Empty>}
          </>
        )}
      </main>
    </Shell>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { type Task, TaskCard, partnerAvatar } from '../components/TaskCard'
import { Empty, ErrorLine, Icon, UserLink } from '../components/ui'
import { api, errorText } from '../lib/api'
import { loginPath, useMe, useRequireLogin } from '../lib/auth'
import type { UserRef } from '../lib/types'
import './community.css'

type Knowledge = { categories: { key: string; name: string; intro: string; cards: { id: string; title: string; meta: string }[] }[] }
type Ev = {
  id: string
  title: string
  city: string
  district: string
  km: number | null
  date: string
  timeText: string
  description: string
  organizer: UserRef
  organizerType: 'person' | 'partner'
  organizerName: string
  isNew: boolean
}
type Answer = { id: string; user: UserRef; roleLabel: 'host' | 'expert' | 'member'; text: string; endorsed: boolean }
type Question = { id: string; title: string; asker: UserRef; date: string; answers: Answer[] }
type Tab = 'kp' | 'ev' | 'tk' | 'qa'
type Geo = 'idle' | 'pending' | 'none' | { lat: number; lng: number }

const TABS: { k: Tab; name: string; icon: string }[] = [
  { k: 'kp', name: '科普', icon: 'menu_book' },
  { k: 'ev', name: '活动', icon: 'event' },
  { k: 'tk', name: '任务', icon: 'task_alt' },
  { k: 'qa', name: '问答', icon: 'forum' },
]
const TSEGS = [
  { k: 'all', name: '全部' },
  { k: 'person', name: '个人发布' },
  { k: 'partner', name: '商户发布' },
] as const

/** 设计稿 WebCommunity.dc.html / WebCommunityMobile.dc.html */
export default function Community() {
  const { me } = useMe()
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = raw === 'ev' || raw === 'tk' || raw === 'qa' ? raw : 'kp'
  const pick = (k: Tab) => setParams(k === 'kp' ? {} : { tab: k })
  const askRef = useRef<HTMLInputElement>(null)
  const [focusTick, setFocusTick] = useState(0)

  useEffect(() => {
    if (focusTick && tab === 'qa') askRef.current?.focus()
  }, [focusTick, tab])

  return (
    <Shell page="community">
      <main className="wrap comm">
        <aside>
          <nav className="snav" aria-label="社区分类">
            {TABS.map((t) => (
              <button key={t.k} className={t.k === tab ? 'on' : ''} onClick={() => pick(t.k)}>
                <Icon name={t.icon} />
                {t.name}
              </button>
            ))}
          </nav>
          <div className="card doc">
            <div className="row">
              <Link className="user" to="/u/m_chen">
                <span className="uav" style={{ background: '#B4653A' }}>
                  陈
                </span>
                <span className="un">示例·陈姐</span>
              </Link>
              <span className="tag t-run">堆肥医生</span>
            </div>
            <div className="mu" style={{ marginTop: 6 }}>
              专业农人
            </div>
            <Link className="btn bg" style={{ width: '100%', marginTop: 12, height: 40 }} to="/community?tab=qa" onClick={() => setFocusTick((n) => n + 1)}>
              去问诊
            </Link>
          </div>
        </aside>
        <section style={{ minWidth: 0 }}>
          {tab === 'kp' && <KpTab />}
          {tab === 'ev' && <EvTab newPath={me ? '/community/events/new' : loginPath('/community/events/new')} />}
          {tab === 'tk' && <TkTab newPath={me ? '/community/tasks/new' : loginPath('/community/tasks/new')} />}
          {tab === 'qa' && <QaTab askRef={askRef} />}
        </section>
      </main>
    </Shell>
  )
}

function KpTab() {
  const [kp, setKp] = useState(0)
  const q = useQuery({ queryKey: ['knowledge'], queryFn: () => api.get<Knowledge>('/api/knowledge') })
  const cats = q.data?.categories ?? []
  const cur = cats[kp]
  if (q.isError) return <Empty>科普加载失败</Empty>
  if (!cur) return null
  return (
    <>
      <div className="subs" role="tablist">
        {cats.map((k, i) => (
          <button key={k.key} className={i === kp ? 'on' : ''} role="tab" aria-selected={i === kp} onClick={() => setKp(i)}>
            {k.name}
          </button>
        ))}
      </div>
      <div className="intro">{cur.intro}</div>
      <div className="g3">
        {cur.cards.map((c) => (
          <div className="card kc" key={c.id}>
            <div className="ic">
              <Icon name="menu_book" />
            </div>
            <div className="t">{c.title}</div>
            <div className="mu" style={{ marginTop: 6 }}>
              {c.meta}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function EvTab({ newPath }: { newPath: string }) {
  const [geo, setGeo] = useState<Geo>('idle')
  const [region, setRegion] = useState<string | null>(null)

  // 第一次打开本页签时问一次定位
  useEffect(() => {
    if (!navigator.geolocation) return setGeo('none')
    setGeo('pending')
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setGeo('none'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    )
  }, [])

  const here = typeof geo === 'object' ? geo : null
  const q = useQuery({
    queryKey: ['events', here?.lat ?? null, here?.lng ?? null],
    queryFn: () => api.get<{ items: Ev[]; cities: string[] }>(here ? `/api/events?lat=${here.lat}&lng=${here.lng}` : '/api/events'),
    enabled: geo !== 'idle' && geo !== 'pending',
  })
  const all = q.data?.items ?? []
  const located = !!here
  const r = region ?? (located ? '附近' : '全部')
  const regs = [...(located ? ['附近'] : []), '全部', ...(q.data?.cities ?? [])]
  const near = all.filter((e) => e.km !== null && e.km < 50).sort((a, b) => (a.km ?? 0) - (b.km ?? 0))
  const evs = r === '附近' ? near : (r === '全部' ? all.slice() : all.filter((e) => e.city === r)).sort((a, b) => a.date.localeCompare(b.date))
  const nearest = near[0]

  return (
    <>
      <div className="bar">
        {nearest && (
          <span className="locb">
            <Icon name="my_location" />
            {[nearest.city, nearest.district].filter(Boolean).join(' · ')}
          </span>
        )}
        {q.isSuccess &&
          regs.map((x) => (
            <button key={x} className={x === r ? 'chip on' : 'chip'} onClick={() => setRegion(x)}>
              {x}
            </button>
          ))}
        <Link className="btn bp r" to={newPath}>
          <Icon name="add" />
          发布本地活动
        </Link>
      </div>
      <div className="g2">
        {evs.map((e) => {
          const partner = e.organizerType === 'partner'
          const dist = e.km === null ? '' : e.km < 50 ? `距你 ${e.km} km` : `约 ${e.km} km`
          return (
            <div className="card" style={{ display: 'flex', gap: 14 }} key={e.id}>
              <div className="date">
                <b>{Number(e.date.slice(8, 10))}</b>
                <span>{Number(e.date.slice(5, 7))}月</span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ct">{e.title}</div>
                <div className="mu">{[e.city, e.district, dist].filter(Boolean).join(' · ')}</div>
                <div className="row" style={{ marginTop: 10, justifyContent: 'flex-start' }}>
                  <UserLink user={partner ? { ...e.organizer, name: e.organizerName, avatar: partnerAvatar(e.organizerName) } : e.organizer} />
                  <span className={partner ? 'tag t-prep' : 'tag t-run'}>{partner ? '商户' : '个人'}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {q.isError && <Empty>活动加载失败</Empty>}
      {q.isSuccess && evs.length === 0 && <Empty>这个地区还没有活动</Empty>}
    </>
  )
}

function TkTab({ newPath }: { newPath: string }) {
  const [tf, setTf] = useState<(typeof TSEGS)[number]['k']>('all')
  const q = useQuery({ queryKey: ['tasks'], queryFn: () => api.get<{ items: Task[] }>('/api/tasks') })
  const tasks = (q.data?.items ?? []).filter((t) => tf === 'all' || t.publisherType === tf)
  return (
    <>
      <div className="bar">
        <div className="seg" role="tablist">
          {TSEGS.map((s) => (
            <button key={s.k} className={s.k === tf ? 'on' : ''} role="tab" aria-selected={s.k === tf} onClick={() => setTf(s.k)}>
              {s.name}
            </button>
          ))}
        </div>
        <Link className="btn bp r" to={newPath}>
          <Icon name="add" />
          发布任务
        </Link>
      </div>
      <div className="g2">
        {tasks.map((t) => (
          <TaskCard key={t.id} t={t} />
        ))}
      </div>
      {q.isError && <Empty>任务加载失败</Empty>}
      {q.isSuccess && tasks.length === 0 && <Empty>还没有任务</Empty>}
    </>
  )
}

function QaTab({ askRef }: { askRef: RefObject<HTMLInputElement> }) {
  const qc = useQueryClient()
  const requireLogin = useRequireLogin()
  const [title, setTitle] = useState('')
  const [err, setErr] = useState('')
  const q = useQuery({ queryKey: ['questions'], queryFn: () => api.get<{ items: Question[] }>('/api/questions') })
  const ask = useMutation({
    mutationFn: () => api.post('/api/questions', { title: title.trim() }),
    onSuccess: () => {
      setTitle('')
      return qc.invalidateQueries({ queryKey: ['questions'] })
    },
    onError: (e) => setErr(errorText(e)),
  })
  const submit = () => {
    if (!requireLogin('/community?tab=qa')) return
    setErr('')
    ask.mutate()
  }
  return (
    <>
      <div className="ask" style={err ? { marginBottom: 0 } : undefined}>
        <input ref={askRef} aria-label="你的问题" placeholder="写下你的问题" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()} />
        <button className="btn bp" disabled={ask.isPending} onClick={submit}>
          提交问题
        </button>
      </div>
      {err && (
        <div style={{ marginBottom: 16 }}>
          <ErrorLine text={err} />
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {(q.data?.items ?? []).map((it) => (
          <QuestionCard key={it.id} q={it} />
        ))}
      </div>
      {q.isError && <Empty>问答加载失败</Empty>}
      {q.isSuccess && q.data.items.length === 0 && <Empty>还没有问题</Empty>}
    </>
  )
}

function QuestionCard({ q }: { q: Question }) {
  const { me } = useMe()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: ['questions'] })
  const answer = useMutation({
    mutationFn: () => api.post(`/api/questions/${q.id}/answers`, { text: text.trim() }),
    onSuccess: () => {
      setText('')
      return refresh()
    },
    onError: (e) => setErr(errorText(e)),
  })
  const endorse = useMutation({
    mutationFn: (id: string) => api.post(`/api/answers/${id}/endorse`, { endorsed: true }),
    onSuccess: refresh,
    onError: (e) => setErr(errorText(e)),
  })
  const canEndorse = me?.role === 'expert' || me?.role === 'admin'
  const submit = () => {
    setErr('')
    answer.mutate()
  }
  return (
    <div className="card qa">
      <div className="q">{q.title}</div>
      <div style={{ marginTop: 8 }}>
        <UserLink user={q.asker} /> <span className="mu">提问</span>
      </div>
      {q.answers.map((a) => (
        <div className="a" key={a.id}>
          <div style={{ marginBottom: 6 }}>
            <UserLink user={a.user} />
            {a.roleLabel === 'host' && (
              <>
                {' '}
                <span className="tag t-o">主理人经验</span>
              </>
            )}
            {a.roleLabel === 'expert' && (
              <>
                {' '}
                <span className="tag t-run">专家</span>
              </>
            )}
            {a.endorsed && (
              <>
                {' '}
                <span className="tag t-run">专家认可</span>
              </>
            )}
            {canEndorse && !a.endorsed && (
              <>
                {' '}
                <button style={{ border: 0, background: 'none', padding: 0, color: '#2E4B34', fontSize: 13, cursor: 'pointer' }} disabled={endorse.isPending} onClick={() => endorse.mutate(a.id)}>
                  认可
                </button>
              </>
            )}
          </div>
          {a.text}
        </div>
      ))}
      {q.answers.length === 0 && (
        <div className="mu" style={{ marginTop: 10 }}>
          暂无回答
        </div>
      )}
      {me && (
        <div className="ask ans" style={{ marginTop: 12, marginBottom: 0 }}>
          <input aria-label="回答" placeholder="写下回答" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()} />
          <button className="btn bp" disabled={answer.isPending} onClick={submit}>
            回答
          </button>
        </div>
      )}
      <ErrorLine text={err} />
    </div>
  )
}

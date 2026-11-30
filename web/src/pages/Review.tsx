import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import './review.css'

type Application = { id: string; nickname: string; identity: 'station' | 'partner' | 'member'; area: string; phone: string; note: string; time: string }
type ProfileItem = { stationId: string; name: string; completeness: number; missing: string[] }
type TaskItem = { id: string; title: string; publisherName: string; rewardText: string; place: string; timeText: string; description: string }
type EventItem = { id: string; title: string; city: string; district: string; date: string; organizerName: string; description?: string }
type ReviewData = { places: { id: string; name: string; type: 'station' | 'partner' }[]; applications: Application[]; profiles: ProfileItem[]; tasks: TaskItem[]; events: EventItem[] }
type Action = 'approve' | 'reject'

const IDENTITY = { station: '堆肥站', partner: '伙伴商户', member: '参与成员' } as const
const titleStyle = { fontWeight: 600, fontSize: 16.5 } as const
const join = (...parts: string[]) => parts.filter(Boolean).join(' · ')
// 同一栏有多张卡片时的间距（设计稿每栏只有一张）
const gap = (i: number) => (i ? { marginTop: 12 } : undefined)

/** 设计稿 WebReview.dc.html */
export default function Review() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin-review'], queryFn: () => api.get<ReviewData>('/api/admin/review') })
  const data = q.data
  const [comments, setComments] = useState<Record<string, string>>({})
  const [owned, setOwned] = useState<Record<string, string>>({})
  const [err, setErr] = useState<{ id: string; text: string } | null>(null)

  const act = useMutation({
    mutationFn: (v: { id: string; path: string; body?: { action: Action; comment?: string } | { stationId: string } }) => api.post(v.path, v.body ?? {}),
    onMutate: () => setErr(null),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-review'] })
      void qc.invalidateQueries({ queryKey: ['workbench-admin'] })
    },
    onError: (e, v) => setErr({ id: v.id, text: errorText(e) }),
  })
  const errOf = (id: string) => (err?.id === id ? <ErrorLine text={err.text} /> : null)
  const cnt = (n: number) => <span className={n ? 'cnt' : 'cnt z'}>{n}</span>

  return (
    <Shell page="review">
      <main className="wrap">
        <Link className="backl" to="/workbench/admin">
          <Icon name="arrow_back" />
          返回工作台
        </Link>
        <h1 className="h1">审核台</h1>
        {q.isError && <Empty>审核台加载失败</Empty>}
        {data && (
          <>
            <div className="rv">
              <section className="col">
                <div className="ch">
                  <span className="h2">加入申请</span>
                  {cnt(data.applications.length)}
                </div>
                {data.applications.map((a, i) => (
                  <div className="card rc" key={a.id} style={gap(i)}>
                    <div className="row">
                      <span style={titleStyle}>{a.nickname}</span>
                      <span className="tag t-run">{IDENTITY[a.identity]}</span>
                    </div>
                    <div className="meta">
                      <span>所在区域</span>
                      <span>{a.area}</span>
                      <span>手机</span>
                      <span>{a.phone}</span>
                      <span>说明</span>
                      <span>{a.note}</span>
                      <span>提交时间</span>
                      <span>{a.time}</span>
                    </div>
                    {a.identity !== 'member' && (
                      <select className="own" aria-label="交给申请人主理" value={owned[a.id] ?? ''} onChange={(e) => setOwned({ ...owned, [a.id]: e.target.value })}>
                        <option value="">交给申请人主理</option>
                        {data.places
                          .filter((p) => p.type === a.identity)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    )}
                    <div className="btns">
                      <button
                        className="btn bp"
                        disabled={act.isPending}
                        onClick={() => act.mutate({ id: a.id, path: `/api/admin/applications/${a.id}/handle`, body: owned[a.id] ? { stationId: owned[a.id] } : undefined })}
                      >
                        标记已处理
                      </button>
                    </div>
                    {errOf(a.id)}
                  </div>
                ))}
                {data.applications.length === 0 && (
                  <div className="card empty">
                    <Icon name="task_alt" />
                    没有待处理的申请
                  </div>
                )}
              </section>
              <section className="col">
                <div className="ch">
                  <span className="h2">站点资料待审核</span>
                  {cnt(data.profiles.length)}
                </div>
                {data.profiles.map((p, i) => {
                  const review = (action: Action) => act.mutate({ id: p.stationId, path: `/api/admin/profiles/${p.stationId}/review`, body: { action, comment: comments[p.stationId] ?? '' } })
                  return (
                    <div className="card rc" key={p.stationId} style={gap(i)}>
                      <div className="row">
                        <span style={titleStyle}>{p.name}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="prog">
                            <div style={{ width: `${p.completeness}%` }} />
                          </span>
                          <span className="mu">{p.completeness}%</span>
                        </span>
                      </div>
                      <div className="miss">
                        {p.missing.map((m) => (
                          <span className="tag t-prep" key={m}>
                            {m}
                          </span>
                        ))}
                      </div>
                      <Link className="btn bg" to={`/stations/${p.stationId}?preview=1`} style={{ height: 40 }}>
                        <Icon name="visibility" />
                        预览前台效果
                      </Link>
                      <input
                        className="input"
                        aria-label="退回意见"
                        placeholder="退回意见（通过可不填）"
                        maxLength={200}
                        value={comments[p.stationId] ?? ''}
                        onChange={(e) => setComments({ ...comments, [p.stationId]: e.target.value })}
                      />
                      <div className="btns">
                        <button className="btn bp" disabled={act.isPending} onClick={() => review('approve')}>
                          通过并发布
                        </button>
                        <button className="btn bg" disabled={act.isPending} onClick={() => review('reject')}>
                          退回
                        </button>
                      </div>
                      {errOf(p.stationId)}
                    </div>
                  )
                })}
                {data.profiles.length === 0 && (
                  <div className="card empty">
                    <Icon name="task_alt" />
                    没有待审核的资料卡
                  </div>
                )}
              </section>
            </div>
            {/* 设计稿只有上面两栏：任务和活动发布后也要审核，沿用同样的栏和卡片 */}
            <div className="rv">
              <section className="col">
                <div className="ch">
                  <span className="h2">任务待审</span>
                  {cnt(data.tasks.length)}
                </div>
                {data.tasks.map((t, i) => {
                  const review = (action: Action) => act.mutate({ id: t.id, path: `/api/admin/tasks/${t.id}/review`, body: { action } })
                  return (
                    <div className="card rc" key={t.id} style={gap(i)}>
                      <div className="row">
                        <span style={titleStyle}>{t.title}</span>
                      </div>
                      <div className="mu">{join(t.publisherName, t.rewardText)}</div>
                      <div className="mu">{join(t.place, t.timeText)}</div>
                      {t.description && <div style={{ fontSize: 14.5 }}>{t.description}</div>}
                      <div className="btns">
                        <button className="btn bp" disabled={act.isPending} onClick={() => review('approve')}>
                          通过
                        </button>
                        <button className="btn bg" disabled={act.isPending} onClick={() => review('reject')}>
                          退回
                        </button>
                      </div>
                      {errOf(t.id)}
                    </div>
                  )
                })}
                {data.tasks.length === 0 && (
                  <div className="card empty">
                    <Icon name="task_alt" />
                    没有待审核的任务
                  </div>
                )}
              </section>
              <section className="col">
                <div className="ch">
                  <span className="h2">活动待审</span>
                  {cnt(data.events.length)}
                </div>
                {data.events.map((e, i) => {
                  const review = (action: Action) => act.mutate({ id: e.id, path: `/api/admin/events/${e.id}/review`, body: { action } })
                  return (
                    <div className="card rc" key={e.id} style={gap(i)}>
                      <div className="row">
                        <span style={titleStyle}>{e.title}</span>
                      </div>
                      <div className="mu">{join(e.city, e.district, e.date)}</div>
                      <div className="mu">{e.organizerName}</div>
                      {e.description && <div style={{ fontSize: 14.5 }}>{e.description}</div>}
                      <div className="btns">
                        <button className="btn bp" disabled={act.isPending} onClick={() => review('approve')}>
                          通过
                        </button>
                        <button className="btn bg" disabled={act.isPending} onClick={() => review('reject')}>
                          退回
                        </button>
                      </div>
                      {errOf(e.id)}
                    </div>
                  )
                })}
                {data.events.length === 0 && (
                  <div className="card empty">
                    <Icon name="task_alt" />
                    没有待审核的活动
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </Shell>
  )
}

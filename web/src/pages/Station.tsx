import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Empty, Icon, UserLink } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { loginPath, useMe } from '../lib/auth'
import type { UserRef } from '../lib/types'
import './station.css'

type Img = { url: string; caption: string }
export type StationDetail = {
  id: string
  type: 'station' | 'partner'
  name: string
  area: string
  status: 'running' | 'preparing' | 'paused'
  fertility: number
  joined: string
  profile: {
    oneLine: string
    intro: string
    tags: string[]
    address: string
    contact: string
    guide: string[]
    warning: string
    openHours: string
    extraReject: string
    cover: Img | null
    images: (Img & { id: string })[]
  } | null
  blacklist: string[]
  round: { id: string; title: string; statusText: string; events: { type: string; date: string; text: string; photoUrl: string; pass: boolean | null }[] } | null
  contributors: UserRef[]
  partner: { category: string; deliveries: number; stdBuckets: number; consignSlots: number; benefits: string[]; linkedStation: { id: string; name: string } | null } | null
}

export const STATUS_TEXT: Record<StationDetail['status'], string> = { running: '运行中', preparing: '筹备中', paused: '已暂停' }
const TAG_ICONS: Record<string, string> = { 有菜地: 'yard', 可参观: 'visibility', 可停车: 'local_parking', 有寄卖: 'storefront', 亲子友好: 'groups', 近公交: 'place', 有厕所: 'check', 可带宠物: 'eco' }
const GRADS = ['linear-gradient(135deg,#5f7a52,#2E4B34)', 'linear-gradient(135deg,#9bb08f,#5f7a52)', 'linear-gradient(135deg,#c69a52,#8a6a14)']
const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } as const

/** 设计稿 WebStation.dc.html */
export default function Station() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { me } = useMe()
  const preview = params.get('preview') === '1'
  const q = useQuery({ queryKey: ['station', id, preview], queryFn: () => api.get<StationDetail>(`/api/stations/${encodeURIComponent(id)}${preview ? '?preview=1' : ''}`), retry: false })
  const s = q.data

  if (s?.type === 'partner') return <Navigate to={`/partners/${s.id}${preview ? '?preview=1' : ''}`} replace />

  const p = s?.profile ?? null
  const gallery = p ? [...(p.cover ? [{ id: 'cover', url: p.cover.url, caption: p.cover.caption.replace(/^封面：/, '') }] : []), ...p.images] : []
  const record = `/record?station=${id}`

  return (
    <Shell page="station">
      <main className="wrap">
        <Link className="backl" to="/">
          <Icon name="arrow_back" />
          返回地图
        </Link>
        {q.isError && <Empty>{q.error instanceof ApiError && q.error.status === 404 ? '没有这个站' : '站点加载失败'}</Empty>}
        {s && (
          <>
            <section className="hero">
              {p?.cover?.url ? <img src={p.cover.url} alt={p.cover.caption} style={fill} /> : p?.cover && <span className="cap">{p.cover.caption}</span>}
              <div className="in" style={{ position: 'relative' }}>
                <h1>{s.name}</h1>
                <div className="meta">
                  <span className="tag">{STATUS_TEXT[s.status]}</span>
                  <span className="tag">{s.area}</span>
                  <span className="fl">
                    <Icon name="eco" />
                    {s.fertility}
                    <small>肥力</small>
                  </span>
                </div>
              </div>
            </section>
            <div className="cols">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
                {!p && <Empty>资料卡还没有发布</Empty>}
                {p && (
                  <>
                    <div className="card">
                      <span className="h2">介绍</span>
                      <p className="lead" style={{ marginTop: 10 }}>
                        {p.oneLine}
                      </p>
                      {p.intro && <p className="desc">{p.intro}</p>}
                      {p.tags.length > 0 && (
                        <div className="chips">
                          {p.tags.map((t) => (
                            <span key={t}>
                              {TAG_ICONS[t] && <Icon name={TAG_ICONS[t]} />}
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {gallery.length > 0 && (
                      <div className="card">
                        <span className="h2">图片</span>
                        <div className="gallery" style={{ marginTop: 12 }}>
                          {gallery.map((g, i) =>
                            g.url ? (
                              <div className="ph-img" key={g.id} style={{ background: GRADS[i % 3], position: 'relative', overflow: 'hidden' }}>
                                <img src={g.url} alt={g.caption} style={fill} />
                              </div>
                            ) : (
                              <div className="ph-img" key={g.id} style={{ background: GRADS[i % 3] }}>
                                {g.caption}
                              </div>
                            ),
                          )}
                        </div>
                      </div>
                    )}
                    {(p.guide.length > 0 || p.warning) && (
                      <div className="card">
                        <span className="h2">到达指引</span>
                        <div className="steps" style={{ marginTop: 12 }}>
                          {p.guide.map((g, i) => (
                            <div className="step" key={i}>
                              <b>{i + 1}</b>
                              {g}
                            </div>
                          ))}
                        </div>
                        {p.warning && (
                          <div className="warn">
                            <Icon name="warning" />
                            {p.warning}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="card">
                      <span className="h2">投递规则</span>
                      <dl className="rules" style={{ margin: '12px 0 0' }}>
                        {p.openHours && (
                          <>
                            <dt>开放时间</dt>
                            <dd>{p.openHours}</dd>
                          </>
                        )}
                        <dt>不能收</dt>
                        <dd>
                          <div className="ban">
                            {s.blacklist.map((b) => (
                              <span key={b}>{b}</span>
                            ))}
                          </div>
                        </dd>
                        {p.extraReject && (
                          <>
                            <dt>本站补充</dt>
                            <dd>{p.extraReject}</dd>
                          </>
                        )}
                        <dt>完成标准</dt>
                        <dd>倒料 → 盖木屑（盖到看不见厨余）→ 记一笔</dd>
                      </dl>
                    </div>
                  </>
                )}
              </div>
              <aside className="side">
                <Link className="btn bp" style={{ width: '100%', height: 50, fontSize: 16.5 }} to={me ? record : loginPath(record)}>
                  <Icon name="add" />
                  在这里记一笔
                </Link>
                {s.round && (
                  <div className="card">
                    <div className="row">
                      <span className="h2">本站这一轮</span>
                      <span className="tag t-o">{s.round.statusText}</span>
                    </div>
                    <div className="mu" style={{ margin: '4px 0 12px' }}>
                      {s.round.title}
                    </div>
                    <div className="tl">
                      {s.round.events.map((e, i) => (
                        <div className="it" key={i}>
                          <span className="dot" />
                          <div className="d">
                            {e.date} · {e.type}
                          </div>
                          <div className="t">
                            {e.text}
                            {e.pass === true && (
                              <>
                                {' '}
                                <span className="tag t-run">检测达标</span>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="card">
                  <div className="row">
                    <span className="h2">贡献者</span>
                    <span className="mu">{s.contributors.length} 人</span>
                  </div>
                  <div className="ppl">
                    {s.contributors.map((u, i) =>
                      u.id ? (
                        <UserLink key={u.id} user={u} />
                      ) : (
                        <span className="anon" key={`anon${i}`}>
                          <span className="uav">
                            <Icon name="person" style={{ fontSize: 16 }} />
                          </span>
                          一位邻居
                        </span>
                      ),
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </Shell>
  )
}

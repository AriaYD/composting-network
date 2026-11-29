import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Empty, Icon } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { loginPath, useMe } from '../lib/auth'
import { STATUS_TEXT, type StationDetail } from './Station'
import './partner.css'

const PERK_ICONS = ['coffee', 'storefront', 'sell']

/** 设计稿 WebPartner.dc.html */
export default function Partner() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { me } = useMe()
  const preview = params.get('preview') === '1'
  const q = useQuery({ queryKey: ['station', id, preview], queryFn: () => api.get<StationDetail>(`/api/stations/${encodeURIComponent(id)}${preview ? '?preview=1' : ''}`), retry: false })
  const s = q.data

  if (s?.type === 'station') return <Navigate to={`/stations/${s.id}${preview ? '?preview=1' : ''}`} replace />

  const p = s?.profile ?? null
  const pt = s?.partner ?? null
  const apply = '/apply?identity=partner'
  const lead = p ? p.oneLine || p.intro : ''

  return (
    <Shell page="partner">
      <main className="wrap">
        <Link className="backl" to="/">
          <Icon name="arrow_back" />
          返回地图
        </Link>
        {q.isError && <Empty>{q.error instanceof ApiError && q.error.status === 404 ? '没有这个商户' : '商户加载失败'}</Empty>}
        {s && pt && (
          <>
            <div className="ph-head">
              <div className="logo2">{s.name.replace('示例·', '').charAt(0)}</div>
              <div>
                <h1>{s.name}</h1>
                <div className="meta">
                  <span className="tag t-o">伙伴商户</span>
                  <span className={s.status === 'running' ? 'tag t-run' : 'tag t-prep'}>{STATUS_TEXT[s.status]}</span>
                  <span className="mu">
                    {s.area} · {s.joined} 加入
                  </span>
                </div>
              </div>
              <Link className="btn bp join" to={me ? apply : loginPath(apply)}>
                <Icon name="handshake" />
                我也想成为伙伴商户
              </Link>
            </div>
            <div className="kpis">
              <div className="kpi">
                <span className="ic">
                  <Icon name="recycling" />
                </span>
                <b>{pt.deliveries}</b>
                <span>投递次数</span>
              </div>
              <div className="kpi">
                <span className="ic">
                  <Icon name="delete" />
                </span>
                <b>{pt.stdBuckets}</b>
                <span>标准桶</span>
              </div>
              <div className="kpi">
                <span className="ic">
                  <Icon name="storefront" />
                </span>
                <b>{pt.consignSlots}</b>
                <span>寄卖位</span>
              </div>
            </div>
            <div className="cols">
              <div className="card">
                {p?.cover &&
                  (p.cover.url ? (
                    <div className="cover" style={{ position: 'relative', overflow: 'hidden' }}>
                      <img src={p.cover.url} alt={p.cover.caption} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  ) : (
                    <div className="cover">{p.cover.caption}</div>
                  ))}
                <span className="h2">它为社区做的事</span>
                <div style={{ marginTop: 8 }}>
                  {pt.benefits.map((b, i) => (
                    <div className="perk" key={i}>
                      <Icon name={PERK_ICONS[i] ?? 'eco'} />
                      {b}
                    </div>
                  ))}
                </div>
              </div>
              {(p || pt.linkedStation) && (
                <div className="card">
                  <span className="h2">介绍与指引</span>
                  {lead && <p style={{ margin: '10px 0 0', fontSize: 15.5, lineHeight: 1.7 }}>{lead}</p>}
                  {p && p.guide.length > 0 && (
                    <div className="steps">
                      {p.guide.map((g, i) => (
                        <div className="step" key={i}>
                          <b>{i + 1}</b>
                          {g}
                        </div>
                      ))}
                    </div>
                  )}
                  {pt.linkedStation && (
                    <Link className="btn bg" style={{ marginTop: 18 }} to={`/stations/${pt.linkedStation.id}`}>
                      <Icon name="place" />
                      对接站点：{pt.linkedStation.name}
                    </Link>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </Shell>
  )
}

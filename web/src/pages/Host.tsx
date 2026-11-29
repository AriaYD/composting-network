import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RoleLinks } from '../components/RoleSwitch'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { useWorkQueue } from '../components/workQueue'
import { ApiError, api, errorText } from '../lib/api'
import { useMe, useRefreshMe } from '../lib/auth'
import type { UserRef, Visibility } from '../lib/types'
import './host.css'

type HostData = {
  station: { id: string; name: string }
  stations: { id: string; name: string }[]
  kpi: { fertility: number; monthDeliveries: number; pending: number; members: number }
  records: { id: string; user: UserRef; text: string; time: string; photos: number }[]
  claims: { id: string; user: UserRef; taskTitle: string; timeText: string }[]
  profile: { status: 'published' | 'pending' | 'draft'; completeness: number }
  round: { id: string; title: string; testPending: boolean } | null
}

const VIS: { key: Visibility; name: string }[] = [
  { key: 'public', name: '公开' },
  { key: 'station', name: '仅本节点' },
  { key: 'anonymous', name: '匿名' },
]
const STATUS: Record<HostData['profile']['status'], { cls: string; text: string }> = {
  published: { cls: 'tag t-run', text: '已发布' },
  pending: { cls: 'tag t-prep', text: '审核中' },
  draft: { cls: 'tag t-lock', text: '草稿' },
}

/** 设计稿 WebHost.dc.html */
export default function Host() {
  const [params] = useSearchParams()
  const stationId = params.get('stationId') ?? ''
  const q = useQuery({
    queryKey: ['workbench-host', stationId],
    queryFn: () => api.get<HostData>(`/api/workbench/host${stationId ? `?stationId=${encodeURIComponent(stationId)}` : ''}`),
    retry: false,
  })
  const data = q.data
  const none = q.error instanceof ApiError && q.error.status === 404

  return (
    <Shell page="host">
      <main className="wrap">
        <div className="wh">
          <h1 className="h1">主理人工作台</h1>
          {data &&
            (data.stations.length > 1 ? (
              data.stations.map((s) => (
                <Link key={s.id} className={s.id === data.station.id ? 'tag t-o' : 'tag t-lock'} to={`/workbench/host?stationId=${s.id}`} replace aria-current={s.id === data.station.id ? 'true' : undefined}>
                  {s.name}
                </Link>
              ))
            ) : (
              <span className="tag t-o">{data.station.name}</span>
            ))}
          <nav className="seg" aria-label="身份切换">
            <RoleLinks current="host" itemClass={(on) => (on ? 'on' : undefined)} />
          </nav>
        </div>
        {data && <Body key={data.station.id} data={data} />}
        {none && <Empty>你还没有主理的站</Empty>}
        {q.isError && !none && <Empty>工作台加载失败</Empty>}
      </main>
    </Shell>
  )
}

function Body({ data }: { data: HostData }) {
  const { me } = useMe()
  const qc = useQueryClient()
  const refreshMe = useRefreshMe()
  const recs = useWorkQueue(data.records)
  const signs = useWorkQueue(data.claims)
  const [err, setErr] = useState<{ at: 'recs' | 'signs' | 'round' | 'vis'; text: string } | null>(null)
  const refetch = () => qc.invalidateQueries({ queryKey: ['workbench-host'] })

  const confirmRecord = useMutation({
    mutationFn: (id: string) => api.post(`/api/records/${id}/confirm`),
    onSuccess: (_r, id) => {
      setErr(null)
      recs.mark(id, '已确认')
      void refetch()
    },
    onError: (e) => setErr({ at: 'recs', text: errorText(e) }),
  })
  const confirmClaim = useMutation({
    mutationFn: (id: string) => api.post(`/api/task-claims/${id}/confirm`),
    onSuccess: (_r, id) => {
      setErr(null)
      signs.mark(id, '已确认')
      void refetch()
    },
    onError: (e) => setErr({ at: 'signs', text: errorText(e) }),
  })
  const requestTest = useMutation({
    mutationFn: (roundId: string) => api.post('/api/test-requests', { roundId }),
    onSuccess: () => {
      setErr(null)
      void refetch()
    },
    onError: (e) => setErr({ at: 'round', text: errorText(e) }),
  })
  const setVis = useMutation({
    mutationFn: (visibility: Visibility) => api.patch('/api/me', { visibility }),
    onSuccess: () => {
      setErr(null)
      void refreshMe()
    },
    onError: (e) => setErr({ at: 'vis', text: errorText(e) }),
  })

  const status = STATUS[data.profile.status] ?? STATUS.draft
  const id = data.station.id

  return (
    <>
      <div className="kpis">
        <div className="card kpi">
          <span className="ic">
            <Icon name="eco" />
          </span>
          <span>
            <b>{data.kpi.fertility}</b>
            <span>本站肥力</span>
          </span>
        </div>
        <div className="card kpi">
          <span className="ic">
            <Icon name="recycling" />
          </span>
          <span>
            <b>{data.kpi.monthDeliveries}</b>
            <span>本月投递</span>
          </span>
        </div>
        <div className="card kpi warn">
          <span className="ic">
            <Icon name="pending_actions" />
          </span>
          <span>
            <b>{recs.left + signs.left}</b>
            <span>待确认</span>
          </span>
        </div>
        <div className="card kpi">
          <span className="ic">
            <Icon name="groups" />
          </span>
          <span>
            <b>{data.kpi.members}</b>
            <span>本站成员</span>
          </span>
        </div>
      </div>
      <div className="qgrid">
        <div className="card q">
          <div className="qh">
            <span className="h2">记录确认</span>
            <span className={recs.cntClass}>{recs.left}</span>
          </div>
          {recs.list.map((it) => {
            const done = recs.doneText(it.id)
            return (
              <div className="qi" key={it.id}>
                <span className="tx">
                  {it.user.name} · {it.text}
                  <small>
                    {it.time}
                    {it.photos > 0 && ` · 附 ${it.photos} 张照片`}
                  </small>
                </span>
                <button className={done ? 'sm done' : 'sm'} disabled={confirmRecord.isPending} onClick={() => !done && confirmRecord.mutate(it.id)}>
                  {done ?? '确认'}
                </button>
              </div>
            )
          })}
          {recs.list.length === 0 && <div className="empty">暂无待办</div>}
          {err?.at === 'recs' && <ErrorLine text={err.text} />}
        </div>
        <div className="card q">
          <div className="qh">
            <span className="h2">公告报名确认</span>
            <span className={signs.cntClass}>{signs.left}</span>
          </div>
          {signs.list.map((it) => {
            const done = signs.doneText(it.id)
            return (
              <div className="qi" key={it.id}>
                <span className="tx">
                  {it.user.name} 报名「{it.taskTitle}」<small>{it.timeText}</small>
                </span>
                <button className={done ? 'sm done' : 'sm'} disabled={confirmClaim.isPending} onClick={() => !done && confirmClaim.mutate(it.id)}>
                  {done ?? '确认'}
                </button>
              </div>
            )
          })}
          {signs.list.length === 0 && <div className="empty">暂无待办</div>}
          {err?.at === 'signs' && <ErrorLine text={err.text} />}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card q">
            <div className="qh">
              <span className="h2">本站资料卡</span>
              <span className={status.cls}>{status.text}</span>
            </div>
            <div className="mu" style={{ marginBottom: 12 }}>
              完整度 {data.profile.completeness}%
            </div>
            <div className="links">
              <Link className="btn bp" to={`/workbench/profiles/${id}`}>
                <Icon name="edit" />
                编辑本站资料卡
              </Link>
              <Link className="btn bg" to={`/stations/${id}`}>
                <Icon name="visibility" />
                查看前台页面
              </Link>
            </div>
            {/* 设计稿没有这一行：专家工作台的「待检测」依赖主理人在这里发起申请 */}
            {data.round && (
              <div className="qi" style={{ marginTop: 12, paddingBottom: 0 }}>
                <span className="tx">{data.round.title}</span>
                {data.round.testPending ? (
                  <button className="sm done" disabled>
                    已申请检测
                  </button>
                ) : (
                  <button className="sm o" disabled={requestTest.isPending} onClick={() => requestTest.mutate(data.round!.id)}>
                    申请腐熟检测
                  </button>
                )}
              </div>
            )}
            {err?.at === 'round' && <ErrorLine text={err.text} />}
          </div>
          <div className="card q">
            <div className="qh">
              <span className="h2">名字可见性</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {VIS.map((v) => (
                <button key={v.key} className={v.key === me?.visibility ? 'chip on' : 'chip'} onClick={() => v.key !== me?.visibility && setVis.mutate(v.key)}>
                  {v.name}
                </button>
              ))}
            </div>
            {err?.at === 'vis' && <ErrorLine text={err.text} />}
          </div>
          <div className="card q">
            <div className="qh">
              <span className="h2">后续开放</span>
            </div>
            <div className="lockr">
              <span>论坛</span>
              <span className="tag t-lock">未开放</span>
            </div>
            <div className="lockr">
              <span>伙伴自助后台</span>
              <span className="tag t-lock">未开放</span>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

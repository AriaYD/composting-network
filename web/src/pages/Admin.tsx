import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { RiceAdminPanel } from '../components/RiceAdminPanel'
import { RoleLinks } from '../components/RoleSwitch'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { useWorkQueue } from '../components/workQueue'
import { api, errorText } from '../lib/api'
import type { UserRef } from '../lib/types'
import './admin.css'

type AdminData = {
  kpi: { applications: number; comments: number; unanswered: number; profiles: number; tasks: number; events: number }
  comments: { id: string; text: string; user: UserRef; stationName: string }[]
}
type ReviewData = {
  applications: { id: string; nickname: string; identity: 'station' | 'partner' | 'member' }[]
  profiles: { stationId: string; name: string; completeness: number }[]
  tasks: { id: string; title: string; publisherName: string }[]
  events: { id: string; title: string; organizerName: string }[]
}

const IDENTITY = { station: '堆肥站', partner: '伙伴商户', member: '参与成员' } as const

/** 设计稿 WebAdmin.dc.html */
export default function Admin() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['workbench-admin'], queryFn: () => api.get<AdminData>('/api/workbench/admin') })
  const review = useQuery({ queryKey: ['admin-review'], queryFn: () => api.get<ReviewData>('/api/admin/review') })
  const data = q.data
  const rv = review.data
  const cmts = useWorkQueue(data?.comments)

  const moderate = useMutation({
    mutationFn: (v: { id: string; action: 'approve' | 'reject' }) => api.post(`/api/comments/${v.id}/moderate`, { action: v.action }),
    onSuccess: (_r, v) => {
      cmts.mark(v.id, v.action === 'approve' ? '已通过' : '已拒绝')
      void qc.invalidateQueries({ queryKey: ['workbench-admin'] })
    },
  })

  return (
    <Shell page="admin">
      <main className="wrap">
        <div className="wh">
          <h1 className="h1">管理员工作台</h1>
          <span className="tag t-o">全网</span>
          <nav className="seg" aria-label="身份切换">
            <RoleLinks current="admin" itemClass={(on) => (on ? 'on' : undefined)} />
          </nav>
        </div>
        {q.isError && <Empty>工作台加载失败</Empty>}
        {data && (
          <>
            <div className="kpis">
              <div className="card kpi warn">
                <span className="ic">
                  <Icon name="person_add" />
                </span>
                <span>
                  <b>{data.kpi.applications}</b>
                  <span>加入申请</span>
                </span>
              </div>
              <div className="card kpi warn">
                <span className="ic">
                  <Icon name="chat" />
                </span>
                <span>
                  <b>{cmts.left}</b>
                  <span>留言待审</span>
                </span>
              </div>
              <div className="card kpi">
                <span className="ic">
                  <Icon name="forum" />
                </span>
                <span>
                  <b>{data.kpi.unanswered}</b>
                  <span>问答待答</span>
                </span>
              </div>
              <div className="card kpi">
                <span className="ic">
                  <Icon name="fact_check" />
                </span>
                <span>
                  <b>{data.kpi.profiles}</b>
                  <span>资料待审</span>
                </span>
              </div>
            </div>
            <div className="qgrid">
              <div className="card q">
                <div className="qh">
                  <span className="h2">审核台</span>
                  <ReviewCount n={data.kpi.applications + data.kpi.profiles + data.kpi.tasks + data.kpi.events} />
                </div>
                {rv?.applications.map((a) => (
                  <div className="qi" key={a.id}>
                    <span className="tx">
                      加入申请
                      <small>
                        {a.nickname} · {IDENTITY[a.identity]}
                      </small>
                    </span>
                  </div>
                ))}
                {rv?.profiles.map((p) => (
                  <div className="qi" key={p.stationId}>
                    <span className="tx">
                      站点资料待审
                      <small>
                        {p.name} · 完整度 {p.completeness}%
                      </small>
                    </span>
                  </div>
                ))}
                {rv?.tasks.map((t) => (
                  <div className="qi" key={t.id}>
                    <span className="tx">
                      任务待审
                      <small>
                        {t.title} · {t.publisherName}
                      </small>
                    </span>
                  </div>
                ))}
                {rv?.events.map((e) => (
                  <div className="qi" key={e.id}>
                    <span className="tx">
                      活动待审
                      <small>
                        {e.title} · {e.organizerName}
                      </small>
                    </span>
                  </div>
                ))}
                <Link className="btn bp" style={{ width: '100%', marginTop: 12 }} to="/workbench/review">
                  <Icon name="fact_check" />
                  打开审核台
                </Link>
              </div>
              <div className="card q">
                <div className="qh">
                  <span className="h2">留言待审</span>
                  <span className={cmts.cntClass}>{cmts.left}</span>
                </div>
                {cmts.list.map((it) => {
                  const done = cmts.doneText(it.id)
                  return (
                    <div className="qi" key={it.id}>
                      <span className="tx">
                        「{it.text}」
                        <small>
                          {it.user.name} · {it.stationName}
                        </small>
                      </span>
                      {done ? (
                        <button className="sm done">{done}</button>
                      ) : (
                        <>
                          <button className="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: it.id, action: 'approve' })}>
                            通过
                          </button>
                          {/* 设计稿只有「通过」：不通过的留言需要一个出口 */}
                          <button className="sm o" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: it.id, action: 'reject' })}>
                            拒绝
                          </button>
                        </>
                      )}
                    </div>
                  )
                })}
                {cmts.list.length === 0 && <div className="empty">暂无待办</div>}
                <ErrorLine text={moderate.isError ? errorText(moderate.error) : null} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="card q">
                  <div className="qh">
                    <span className="h2">站点资料管理</span>
                  </div>
                  <div className="links">
                    <Link className="btn bg" to="/workbench/profiles">
                      <Icon name="edit_note" />
                      编辑站点资料卡
                    </Link>
                  </div>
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
            <RiceAdminPanel />
          </>
        )}
      </main>
    </Shell>
  )
}

function ReviewCount({ n }: { n: number }) {
  return <span className={n ? 'cnt' : 'cnt z'}>{n}</span>
}

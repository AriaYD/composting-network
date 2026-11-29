import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { BadgeShelf, LedgerRows } from '../components/BadgeShelf'
import { Heatmap } from '../components/Heatmap'
import { Shell } from '../components/Shell'
import { Empty, Icon } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { ROLE_TEXT, type Overview, type Role, type UserRef } from '../lib/types'
import './profile.css'

type UserPage = Omit<Overview, 'nextBefore'> & { user: UserRef & { role: Role; title: string; stationName: string; joined: string } }

/** 设计稿 WebProfile.dc.html */
export default function Profile() {
  const { id = '' } = useParams()
  const q = useQuery({ queryKey: ['user', id], queryFn: () => api.get<UserPage>(`/api/users/${encodeURIComponent(id)}`), retry: false })
  const d = q.data
  const u = d?.user

  return (
    <Shell page="profile">
      <main className="wrap">
        <Link className="backl" to="/community">
          <Icon name="arrow_back" />
          返回社区
        </Link>
        {q.isError && <Empty>{q.error instanceof ApiError && q.error.status === 404 ? '这位邻居的主页不公开' : '主页加载失败'}</Empty>}
        {d && u && (
          <div className="mine">
            <aside className="card pc">
              <div className="big">{u.avatar}</div>
              <div className="nm">{u.name}</div>
              <div className="tags">
                {u.role !== 'member' && <span className="tag t-o">{ROLE_TEXT[u.role]}</span>}
                {u.stationName && <span className="tag t-run">{u.stationName.replace('示例·', '')}</span>}
                <span className="tag t-run">{d.tier}</span>
              </div>
              <div className="mu" style={{ marginTop: 8 }}>
                {u.joined} 加入
              </div>
              <div className="stats">
                <div>
                  <b>{d.stats.fertility}</b>
                  <span>肥力</span>
                </div>
                <div>
                  <b>{d.stats.deliveries}</b>
                  <span>投递</span>
                </div>
                <div>
                  <b>{d.stats.labors}</b>
                  <span>劳作</span>
                </div>
                <div>
                  <b>{d.stats.answers}</b>
                  <span>回答</span>
                </div>
              </div>
            </aside>
            <div className="right">
              <Heatmap data={d.heatmap} />
              <BadgeShelf badges={d.badges} />
              <div className="card">
                <span className="h2">TA 的记录</span>
                <div className="tbl" role="table">
                  <LedgerRows rows={d.records} />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </Shell>
  )
}

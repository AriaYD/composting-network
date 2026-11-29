import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { type Activity, ActivityCard } from '../components/ActivityCard'
import { Shell } from '../components/Shell'
import { Empty, Icon } from '../components/ui'
import { ApiError, api } from '../lib/api'
import './feed.css'
import './detail.css'

/** 活动落地页（没有设计稿），沿用 WebFeed.dc.html 的活动卡片 */
export default function ActivityDetail() {
  const { id = '' } = useParams()
  const q = useQuery({ queryKey: ['activities', id], queryFn: () => api.get<Activity>(`/api/feed/activities/${id}`) })
  return (
    <Shell page="feed">
      <main className="wrap">
        <div className="dt-box">
          <Link className="dt-back" to="/feed">
            <Icon name="arrow_back" />
            返回动态
          </Link>
          {q.data && <ActivityCard a={q.data} />}
          {q.isError && <Empty>{q.error instanceof ApiError && q.error.status !== 404 ? '活动加载失败' : '没有这个活动'}</Empty>}
        </div>
      </main>
    </Shell>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { type Task, TaskCard } from '../components/TaskCard'
import { Empty, Icon } from '../components/ui'
import { ApiError, api } from '../lib/api'
import './community.css'
import './detail.css'

/** 任务落地页（没有设计稿），沿用 WebCommunity.dc.html 的任务卡片 */
export default function TaskDetail() {
  const { id = '' } = useParams()
  const q = useQuery({ queryKey: ['tasks', id], queryFn: () => api.get<Task>(`/api/tasks/${id}`) })
  return (
    <Shell page="community">
      <main className="wrap">
        <div className="dt-box">
          <Link className="dt-back" to="/community?tab=tk">
            <Icon name="arrow_back" />
            返回社区
          </Link>
          {q.data && <TaskCard t={q.data} />}
          {q.isError && <Empty>{q.error instanceof ApiError && q.error.status !== 404 ? '任务加载失败' : '没有这个任务'}</Empty>}
        </div>
      </main>
    </Shell>
  )
}

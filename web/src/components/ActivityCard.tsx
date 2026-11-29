import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, errorText } from '../lib/api'
import { useRequireLogin } from '../lib/auth'
import { ErrorLine } from './ui'

export type Activity = {
  id: string
  title: string
  place: string
  date: string
  timeText: string
  description: string
  signups: number
  signed: boolean
  rice: { postUrl: string } | null
}

/** 设计稿 WebFeed.dc.html 的活动卡片（.card.ev），样式在 pages/feed.css，需放在 <Shell page="feed"> 内 */
export function ActivityCard({ a }: { a: Activity }) {
  const qc = useQueryClient()
  const requireLogin = useRequireLogin()
  const [err, setErr] = useState('')
  const toggle = useMutation({
    mutationFn: () => (a.signed ? api.del(`/api/feed/activities/${a.id}/signup`) : api.post(`/api/feed/activities/${a.id}/signup`)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['activities'] }),
    onError: (e) => setErr(errorText(e)),
  })

  return (
    <div className="card ev">
      <div className="date">
        <b>{Number(a.date.slice(8, 10))}</b>
        <span>{Number(a.date.slice(5, 7))}月</span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="t">{a.title}</div>
        <div className="mu" style={{ marginTop: 2 }}>
          {[a.place, a.timeText].filter(Boolean).join(' · ')}
        </div>
        <p>{a.description}</p>
        <div className="row" style={{ marginTop: 12 }}>
          <span className="mu">已报名 {a.signups} 人</span>
          <button
            className={a.signed ? 'join done' : 'join'}
            disabled={toggle.isPending}
            onClick={() => {
              if (!requireLogin()) return
              setErr('')
              toggle.mutate()
            }}
          >
            {a.signed ? '已报名' : '报名'}
          </button>
        </div>
        <ErrorLine text={err} />
      </div>
    </div>
  )
}

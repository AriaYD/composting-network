import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, errorText } from '../lib/api'
import { useRequireLogin } from '../lib/auth'
import type { UserRef } from '../lib/types'
import { ErrorLine, UserLink } from './ui'

export type Task = {
  id: string
  title: string
  type: string
  place: string
  timeText: string
  description: string
  rewardText: string
  publisher: UserRef
  publisherType: 'person' | 'partner'
  publisherName: string
  need: number
  got: number
  claimed: boolean
  contact: string | null
  rice: { postUrl: string } | null
}

/** 商户名的头像字，同设计稿 avOf() */
export const partnerAvatar = (name: string) => name.replace('示例·', '').slice(0, 1)
export const PARTNER_COLOR = '#B4653A'

/** 设计稿 WebCommunity.dc.html 的任务卡片，样式在 pages/community.css，需放在 <Shell page="community"> 内 */
export function TaskCard({ t }: { t: Task }) {
  const qc = useQueryClient()
  const requireLogin = useRequireLogin()
  const [err, setErr] = useState('')
  const claim = useMutation({
    mutationFn: () => api.post(`/api/tasks/${t.id}/claim`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
    onError: (e) => setErr(errorText(e)),
  })
  const full = !t.claimed && t.got >= t.need
  const partner = t.publisherType === 'partner'

  return (
    <div className="card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="ct">{t.title}</span>
        <span className="tag t-o">{t.rewardText}</span>
      </div>
      <div className="mu" style={{ marginTop: 3 }}>
        {[t.place, t.timeText].filter(Boolean).join(' · ')}
      </div>
      <div style={{ marginTop: 8, fontSize: 14.5, lineHeight: 1.65 }}>{t.description}</div>
      {t.contact && (
        <div className="mu" style={{ marginTop: 8 }}>
          联系：{t.contact}
        </div>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {partner ? (
            <span className="user">
              <span className="uav" style={{ background: PARTNER_COLOR }}>
                {partnerAvatar(t.publisherName)}
              </span>
              <span className="un">{t.publisherName}</span>
            </span>
          ) : (
            <UserLink user={t.publisher} />
          )}
          <span className={partner ? 'tag t-prep' : 'tag t-run'}>{partner ? '商户' : '个人'}</span>
          <span className="mu">
            已领 {t.got}/{t.need}
          </span>
        </span>
        <button
          className={t.claimed ? 'take done' : full ? 'take full' : 'take'}
          disabled={claim.isPending}
          onClick={() => {
            if (t.claimed || full) return
            if (!requireLogin()) return
            setErr('')
            claim.mutate()
          }}
        >
          {t.claimed ? '已领取' : full ? '已满员' : '领取'}
        </button>
      </div>
      <ErrorLine text={err} />
    </div>
  )
}

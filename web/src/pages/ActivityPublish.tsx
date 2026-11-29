import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import './task-publish.css'

/** 发布活动（管理员，没有设计稿），沿用 WebTaskPublish.dc.html 的表单样式 */
export default function ActivityPublish() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [place, setPlace] = useState('')
  const [date, setDate] = useState('')
  const [when, setWhen] = useState('')
  const [desc, setDesc] = useState('')
  const [bad, setBad] = useState<'title' | 'date' | null>(null)
  const [err, setErr] = useState('')

  const send = useMutation({
    mutationFn: () => api.post('/api/feed/activities', { title: title.trim(), place: place.trim(), date, timeText: when.trim(), description: desc.trim() }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['activities'] })
      navigate('/feed')
    },
    onError: (e) => setErr(errorText(e)),
  })
  const submit = () => {
    if (!title.trim()) return setBad('title')
    if (!date) return setBad('date')
    setErr('')
    send.mutate()
  }

  return (
    <Shell page="task-publish">
      <main className="wrap">
        <Link className="backl" to="/feed">
          <Icon name="arrow_back" />
          返回动态
        </Link>
        <h1 className="h1" style={{ marginBottom: 18 }}>
          发布活动
        </h1>
        <div style={{ maxWidth: 760 }}>
          <div className="card fsec">
            <label className="lb" htmlFor="ap-title">
              活动标题 <i>*</i>
            </label>
            <input
              id="ap-title"
              className={bad === 'title' ? 'input bad' : 'input'}
              maxLength={60}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                setBad(null)
              }}
            />
            {bad === 'title' && (
              <div className="err">
                <Icon name="error" />
                请填写活动标题
              </div>
            )}
            <label className="lb" htmlFor="ap-place">
              地点
            </label>
            <input id="ap-place" className="input" maxLength={60} value={place} onChange={(e) => setPlace(e.target.value)} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 18 }}>
              <div>
                <label className="lb" htmlFor="ap-date">
                  日期 <i>*</i>
                </label>
                <input
                  id="ap-date"
                  className={bad === 'date' ? 'input bad' : 'input'}
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setBad(null)
                  }}
                />
                {bad === 'date' && (
                  <div className="err">
                    <Icon name="error" />
                    请选择日期
                  </div>
                )}
              </div>
              <div>
                <label className="lb" htmlFor="ap-time">
                  时间
                </label>
                <input id="ap-time" className="input" placeholder="周六 09:00" maxLength={40} value={when} onChange={(e) => setWhen(e.target.value)} />
              </div>
            </div>
            <label className="lb" htmlFor="ap-desc">
              活动说明
            </label>
            <textarea id="ap-desc" className="input" maxLength={500} value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
          <ErrorLine text={err} />
          <div className="acts">
            <Link className="btn bg" to="/feed">
              取消
            </Link>
            <button className="btn bp" disabled={send.isPending} onClick={submit}>
              发布
            </button>
          </div>
        </div>
      </main>
    </Shell>
  )
}

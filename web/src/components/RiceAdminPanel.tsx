import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, api, errorText } from '../lib/api'
import { Empty, ErrorLine, Icon, Seg } from './ui'
import './rice.css'

type Candidate = { type: 'activity' | 'task' | 'news'; id: string; title: string; sub: string; postUrl: string | null }
type RiceStatus = { enabled: boolean; authorized: boolean; handle: string; candidates: Candidate[] }

const TYPE_TEXT = { activity: '活动', task: '任务', news: '近况' }
const AUTH_URL = '/auth/rice/start?next=/workbench/admin'
const AUTH_RESULT: Record<string, { text: string; warn: boolean }> = {
  ok: { text: '稻米账号已授权', warn: false },
  denied: { text: '你取消了稻米授权', warn: true },
  noscope: { text: '稻米账号没有授予发帖权限', warn: true },
  failed: { text: '稻米授权没有成功', warn: true },
}

/** 管理员工作台：把精选的活动、任务、近况发布到稻米社区；设置稻米兑换肥力的比例 */
export function RiceAdminPanel() {
  const [params, setParams] = useSearchParams()
  const [target, setTarget] = useState<Candidate | null>(null)
  const [authResult, setAuthResult] = useState<string | null>(null)
  const [kind, setKind] = useState<Candidate['type']>('activity')
  const { data } = useQuery({ queryKey: ['admin-rice'], queryFn: () => api.get<RiceStatus>('/api/admin/rice') })

  // 稻米授权回来时带 ?rice=ok|denied|noscope|failed
  useEffect(() => {
    const r = params.get('rice')
    if (!r) return
    setAuthResult(r)
    const next = new URLSearchParams(params)
    next.delete('rice')
    setParams(next, { replace: true })
  }, [params, setParams])

  if (!data) return null
  const note = authResult ? AUTH_RESULT[authResult] : null
  const shown = data.candidates.filter((c) => c.type === kind)
  const countOf = (k: Candidate['type']) => data.candidates.filter((c) => c.type === k).length

  return (
    <div className="rz-admin">
      <div className="card q">
        <div className="qh">
          <span className="h2">稻米社区</span>
          {data.enabled && <span className={data.authorized ? 'tag t-run' : 'tag t-prep'}>{data.authorized ? `已授权${data.handle ? ` @${data.handle}` : ''}` : '未授权'}</span>}
        </div>
        {!data.enabled && <Empty>稻米社区发布还没有开通</Empty>}
        {data.enabled && (
          <Seg
            items={(['activity', 'task', 'news'] as const).map((k) => ({ key: k, name: `${TYPE_TEXT[k]} ${countOf(k)}` }))}
            value={kind}
            onChange={setKind}
            style={{ display: 'flex', marginBottom: 6 }}
            stretch
          />
        )}
        <div className="rz-list">
        {data.enabled &&
          shown.map((c) => (
            <div className="qi" key={c.type + c.id}>
              <span className="tx">
                {c.title}
                <small>{c.sub}</small>
              </span>
              {c.postUrl ? (
                <a className="rz-sm o" href={c.postUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="check" />
                  查看帖子
                </a>
              ) : (
                <button className="rz-sm" onClick={() => setTarget(c)}>
                  发布
                </button>
              )}
            </div>
          ))}
        </div>
        {data.enabled && shown.length === 0 && <Empty>没有可以发布的{TYPE_TEXT[kind]}</Empty>}
        {note && (
          <div className={note.warn ? 'rz-note warn' : 'rz-note'} role="status">
            <Icon name={note.warn ? 'error' : 'check'} />
            {note.text}
          </div>
        )}
        {data.enabled && !data.authorized && (
          <a className="btn bg" style={{ width: '100%', marginTop: 12 }} href={AUTH_URL}>
            <Icon name="verified_user" />
            稻米账号授权
          </a>
        )}
      </div>
      <RateCard />
      {target && <PublishSheet target={target} authorized={data.authorized} onClose={() => setTarget(null)} />}
    </div>
  )
}

function PublishSheet({ target, authorized, onClose }: { target: Candidate; authorized: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [needAuth, setNeedAuth] = useState(!authorized)
  const count = [...text].length

  const publish = useMutation({
    mutationFn: () => api.post<{ postUrl: string }>('/api/admin/rice/publish', { type: target.type, id: target.id, text: text.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-rice'] })
      onClose()
    },
    onError: (e) => {
      // 稻米授权 15 分钟过期，过期后要重新授权
      if (e instanceof ApiError && e.code === 'rice_auth_required') setNeedAuth(true)
      setError(errorText(e))
    },
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="rz-dim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rz-sheet" role="dialog" aria-modal="true" aria-label="发布到稻米社区">
        <div className="rz-head">
          <span className="h2">发布到稻米社区</span>
          <button className="x" aria-label="关闭" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="rz-body">
          <div className="rz-link">
            <b>{target.title}</b>
            <small>
              {TYPE_TEXT[target.type]} · {target.sub}
            </small>
          </div>
          <label className="rz-lb" htmlFor="rz-text">
            正文
          </label>
          <textarea id="rz-text" className="rz-area" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="rz-count" style={count > 300 ? { color: '#B4653A' } : undefined}>
            {count}/300
          </div>
          <ErrorLine text={error} />
        </div>
        <div className="rz-foot">
          <button className="btn bg" onClick={onClose}>
            取消
          </button>
          {needAuth ? (
            <a className="btn bp" href={AUTH_URL}>
              稻米账号授权
            </a>
          ) : (
            <button className="btn bp" disabled={publish.isPending || count > 300} onClick={() => publish.mutate()}>
              发布
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function RateCard() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['admin-settings'], queryFn: () => api.get<{ riceRate: number }>('/api/admin/settings') })
  const [rate, setRate] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (data) setRate(String(data.riceRate))
  }, [data])

  const save = useMutation({
    mutationFn: () => api.put<{ riceRate: number }>('/api/admin/settings', { riceRate: Number(rate) }),
    onSuccess: () => {
      setError('')
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      void qc.invalidateQueries({ queryKey: ['admin-settings'] })
      void qc.invalidateQueries({ queryKey: ['me'] })
    },
    onError: (e) => setError(errorText(e)),
  })

  return (
    <div className="card q">
      <div className="qh">
        <span className="h2">兑换比例</span>
      </div>
      <div className="rz-rate">
        <span>1 稻米 =</span>
        <input type="number" inputMode="numeric" min={1} max={100000} aria-label="1 稻米兑换的肥力" value={rate} onChange={(e) => setRate(e.target.value)} />
        <span>肥力</span>
        <button className="rz-sm" style={{ marginLeft: 'auto' }} disabled={save.isPending || saved || !rate} onClick={() => save.mutate()}>
          {saved ? '已保存' : '保存'}
        </button>
      </div>
      <ErrorLine text={error} />
    </div>
  )
}

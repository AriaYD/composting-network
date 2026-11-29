import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, errorText } from '../lib/api'
import { ErrorLine, Icon } from './ui'
import './rice.css'

type Order = { id: string; riceAmount: number; fertility: number; status: 'pending' | 'succeeded' | 'expired' | 'canceled'; time: string }
type Exchange = { enabled: boolean; rate: number; orders: Order[] }

const RESULT: Record<string, { text: string; warn: boolean }> = {
  ok: { text: '兑换成功', warn: false },
  pending: { text: '付款确认中', warn: false },
  failed: { text: '兑换未完成', warn: true },
}

/** 「我的」页的稻米兑换：用稻米积分换肥力，付款在稻米收银台完成 */
export function RiceCard() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const { data } = useQuery({ queryKey: ['exchange'], queryFn: () => api.get<Exchange>('/api/exchange') })

  // 从稻米收银台回来时带 ?exchange=ok|pending|failed
  useEffect(() => {
    const r = params.get('exchange')
    if (!r) return
    setResult(r)
    const next = new URLSearchParams(params)
    next.delete('exchange')
    setParams(next, { replace: true })
    void qc.invalidateQueries({ queryKey: ['exchange'] })
    void qc.invalidateQueries({ queryKey: ['me-overview'] })
  }, [params, setParams, qc])

  const refresh = useMutation({
    mutationFn: (id: string) => api.post<Order>(`/api/exchange/orders/${id}/refresh`),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['exchange'] })
      void qc.invalidateQueries({ queryKey: ['me-overview'] })
    },
  })

  if (!data?.enabled) return null
  const note = result ? RESULT[result] : null

  return (
    <div className="rz-sec">
      <div className="rz-top">
        <span className="h2">稻米兑换</span>
        <span className="tag t-prep">1 稻米 = {data.rate} 肥力</span>
      </div>
      <button className="btn bp" style={{ width: '100%', marginTop: 14 }} onClick={() => setOpen(true)}>
        <Icon name="eco" />
        兑换肥力
      </button>
      {note && (
        <div className={note.warn ? 'rz-note warn' : 'rz-note'} role="status">
          <Icon name={note.warn ? 'error' : 'check'} />
          {note.text}
        </div>
      )}
      {data.orders.slice(0, 5).map((o) => (
        <div className="rz-row" key={o.id}>
          <span className="tx">
            {o.riceAmount} 稻米
            <small>{o.time}</small>
          </span>
          {o.status === 'succeeded' && <span className="pt">+{o.fertility}</span>}
          {o.status === 'pending' && (
            <>
              <span className="tag t-prep">待付款</span>
              <button className="rz-text" disabled={refresh.isPending} onClick={() => refresh.mutate(o.id)}>
                刷新
              </button>
            </>
          )}
          {(o.status === 'expired' || o.status === 'canceled') && <span className="tag rz-tag-off">已关闭</span>}
        </div>
      ))}
      {open && <ExchangeSheet rate={data.rate} onClose={() => setOpen(false)} />}
    </div>
  )
}

function ExchangeSheet({ rate, onClose }: { rate: number; onClose: () => void }) {
  const [amount, setAmount] = useState(1)
  const [error, setError] = useState('')
  const clamp = (n: number) => Math.min(10000, Math.max(1, Math.floor(n) || 1))

  const create = useMutation({
    mutationFn: () => api.post<{ checkoutUrl: string }>('/api/exchange/orders', { riceAmount: amount }),
    // 付款在稻米收银台完成，付完点「返回应用」回到这里
    onSuccess: (r) => window.location.assign(r.checkoutUrl),
    onError: (e) => setError(errorText(e)),
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="rz-dim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rz-sheet" role="dialog" aria-modal="true" aria-label="稻米兑换肥力">
        <div className="rz-head">
          <span className="h2">稻米兑换肥力</span>
          <button className="x" aria-label="关闭" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="rz-body">
          <label className="rz-lb" htmlFor="rz-amount">
            稻米数量
          </label>
          <div className="rz-cnt">
            <div className="rz-step">
              <button aria-label="减少" onClick={() => setAmount(clamp(amount - 1))}>
                <Icon name="remove" />
              </button>
              <input id="rz-amount" type="number" inputMode="numeric" min={1} max={10000} value={amount} onChange={(e) => setAmount(clamp(Number(e.target.value)))} />
              <button aria-label="增加" onClick={() => setAmount(clamp(amount + 1))}>
                <Icon name="add" />
              </button>
            </div>
            <span className="rz-unit">稻米</span>
          </div>
          <div className="rz-get">
            <b>{amount * rate}</b>
            <span>肥力</span>
            <span className="rate">1 稻米 = {rate} 肥力</span>
          </div>
          <ErrorLine text={error} />
        </div>
        <div className="rz-foot">
          <button className="btn bg" onClick={onClose}>
            取消
          </button>
          <button className="btn bp" disabled={create.isPending} onClick={() => create.mutate()}>
            去稻米付款
          </button>
        </div>
      </div>
    </div>
  )
}

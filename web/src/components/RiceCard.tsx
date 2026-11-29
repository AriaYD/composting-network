import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, errorText } from '../lib/api'
import { ErrorLine, Icon } from './ui'
import './rice.css'

type Order = { id: string; riceAmount: number; fertility: number; status: 'pending' | 'succeeded' | 'expired' | 'canceled'; time: string }
type Redeem = { enabled: boolean; riceAmount: number; fertility: number; balance: number; bound: boolean; handle: string; status: 'pending' | 'succeeded' | null }
type Exchange = { enabled: boolean; rate: number; orders: Order[]; redeem: Redeem }

const RESULT: Record<string, { text: string; warn: boolean }> = {
  ok: { text: '兑换成功', warn: false },
  pending: { text: '付款确认中', warn: false },
  failed: { text: '兑换未完成', warn: true },
}
// 绑定稻米账号回来时带 ?rice=bound|taken|denied|failed
const BIND_RESULT: Record<string, { text: string; warn: boolean }> = {
  bound: { text: '稻米账号已绑定', warn: false },
  taken: { text: '这个稻米账号已经绑定了别的账号', warn: true },
  denied: { text: '你取消了稻米授权', warn: true },
  failed: { text: '稻米账号绑定没有成功', warn: true },
}
const BIND_URL = '/auth/rice/start?purpose=bind&next=/mine'

/** 「我的」页的稻米兑换：稻米换肥力在稻米收银台付款；肥力换稻米由稻米的应用钱包发放，每个账号限一次 */
export function RiceCard() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [redeemOpen, setRedeemOpen] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [bindResult, setBindResult] = useState<string | null>(null)
  const { data } = useQuery({ queryKey: ['exchange'], queryFn: () => api.get<Exchange>('/api/exchange') })

  // 从稻米收银台回来时带 ?exchange=ok|pending|failed
  useEffect(() => {
    const r = params.get('exchange')
    const b = params.get('rice')
    if (!r && !b) return
    if (r) setResult(r)
    if (b) {
      setBindResult(b)
      // 绑定成功后直接回到兑换确认
      if (b === 'bound') setRedeemOpen(true)
    }
    const next = new URLSearchParams(params)
    next.delete('exchange')
    next.delete('rice')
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

  if (!data || (!data.enabled && !data.redeem.enabled)) return null
  const note = result ? RESULT[result] : bindResult ? BIND_RESULT[bindResult] : null
  const redeem = data.redeem

  return (
    <div className="rz-sec">
      <div className="rz-top">
        <span className="h2">稻米兑换</span>
        <span className="tag t-prep">1 稻米 = {data.rate} 肥力</span>
      </div>
      {data.enabled && (
        <button className="btn bp" style={{ width: '100%', marginTop: 14 }} onClick={() => setOpen(true)}>
          <Icon name="eco" />
          稻米换肥力
        </button>
      )}
      {redeem.enabled && redeem.status !== 'succeeded' && (
        <button className="btn bg" style={{ width: '100%', marginTop: 10 }} onClick={() => setRedeemOpen(true)}>
          <Icon name="sell" />
          肥力换稻米
        </button>
      )}
      {note && (
        <div className={note.warn ? 'rz-note warn' : 'rz-note'} role="status">
          <Icon name={note.warn ? 'error' : 'check'} />
          {note.text}
        </div>
      )}
      {redeem.status === 'succeeded' && (
        <div className="rz-row">
          <span className="tx">
            换出 {redeem.riceAmount} 稻米
            <small>{redeem.handle ? `@${redeem.handle}` : '已到账'}</small>
          </span>
          <span className="pt">−{redeem.fertility}</span>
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
      {redeemOpen && <RedeemSheet redeem={redeem} onClose={() => setRedeemOpen(false)} />}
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

function RedeemSheet({ redeem, onClose }: { redeem: Redeem; onClose: () => void }) {
  const qc = useQueryClient()
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ riceAmount: number; fertility: number } | null>(null)
  const short = redeem.status !== 'pending' && redeem.balance < redeem.fertility

  const submit = useMutation({
    mutationFn: () => api.post<{ riceAmount: number; fertility: number }>('/api/exchange/redeem'),
    onSuccess: (r) => setDone(r),
    onError: (e) => setError(errorText(e)),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['exchange'] })
      void qc.invalidateQueries({ queryKey: ['me-overview'] })
    },
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="rz-dim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rz-sheet" role="dialog" aria-modal="true" aria-label="肥力兑换稻米">
        <div className="rz-head">
          <span className="h2">肥力兑换稻米</span>
          <button className="x" aria-label="关闭" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {done ? (
          <>
            <div className="rz-ok">
              <div className="c">
                <Icon name="check" />
              </div>
              <span className="h2">已换出 {done.riceAmount} 稻米</span>
              <div className="mu">肥力 −{done.fertility}</div>
            </div>
            <div className="rz-foot">
              <button className="btn bp" onClick={onClose}>
                完成
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="rz-body">
              <div className="rz-get" style={{ marginTop: 16 }}>
                <b>{redeem.riceAmount}</b>
                <span>稻米</span>
                <span className="rate">扣 {redeem.fertility} 肥力</span>
              </div>
              <div className="rz-row" style={{ marginTop: 6 }}>
                <span className="tx">我的肥力</span>
                <span className="pt">{redeem.balance}</span>
              </div>
              <div className="rz-row" style={{ marginTop: 0 }}>
                <span className="tx">稻米账号</span>
                {redeem.bound ? <span>{redeem.handle ? `@${redeem.handle}` : '已绑定'}</span> : <span className="tag t-prep">未绑定</span>}
              </div>
              <div className="rz-row" style={{ marginTop: 0 }}>
                <span className="tx">兑换次数</span>
                <span className="tag rz-tag-off">每个账号限一次</span>
              </div>
              <ErrorLine text={error || (short ? `肥力不够，需要 ${redeem.fertility} 肥力` : '')} />
            </div>
            <div className="rz-foot">
              <button className="btn bg" onClick={onClose}>
                取消
              </button>
              {redeem.bound ? (
                <button className="btn bp" disabled={submit.isPending || short} onClick={() => submit.mutate()}>
                  确认兑换
                </button>
              ) : (
                <a className="btn bp" href={BIND_URL}>
                  绑定稻米账号
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

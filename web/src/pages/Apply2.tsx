import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import { useMe, useRefreshMe } from '../lib/auth'
import './apply2.css'

const IDS: Record<string, { icon: string; title: string }> = {
  station: { icon: 'home_work', title: '堆肥站' },
  partner: { icon: 'storefront', title: '伙伴商户' },
  member: { icon: 'person', title: '参与成员' },
}

/** 设计稿 WebApply2.dc.html */
export default function Apply2() {
  const { me } = useMe()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const refreshMe = useRefreshMe()
  const identity = params.get('identity') ?? ''
  const info = IDS[identity]
  const [nickname, setNickname] = useState(me?.nickname ?? '')
  const [area, setArea] = useState('')
  const [note, setNote] = useState('')
  const [phone, setPhone] = useState('')

  const submit = useMutation({
    mutationFn: () => api.post<{ id: string }>('/api/applications', { identity, nickname, area, note, ...(me?.hasPhone ? {} : { phone: phone.replace(/\s/g, '') }) }),
    onSuccess: async () => {
      await refreshMe()
      navigate('/apply/done')
    },
  })

  if (!info) return <Navigate to="/apply" replace />
  if (!me) return null

  return (
    <Shell page="apply2">
      <main className="wrap">
        <div className="fw">
          <nav className="steps" aria-label="申请进度">
            <span className="s dn">
              <b>
                <Icon name="check" />
              </b>
              <span className="tx">选身份</span>
            </span>
            <span className="ln dn" />
            <span className="s on" aria-current="step">
              <b>2</b>
              <span className="tx">填信息</span>
            </span>
            <span className="ln" />
            <span className="s">
              <b>3</b>
              <span className="tx">已提交</span>
            </span>
          </nav>
          <div className="card fcard">
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <h1 className="h1">填写信息</h1>
              <span className="idpill">
                <Icon name={info.icon} />
                {info.title}
              </span>
            </div>
            <div className="grid2">
              <div className="fld">
                <label className="lb" htmlFor="wa-nick">
                  称呼
                </label>
                <input id="wa-nick" className="input" placeholder="昵称即可" maxLength={20} value={nickname} onChange={(e) => setNickname(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lb" htmlFor="wa-area">
                  所在区域
                </label>
                <input id="wa-area" className="input" placeholder="喜洲 / 古城 / 下关" maxLength={40} value={area} onChange={(e) => setArea(e.target.value)} />
              </div>
            </div>
            <div className="fld">
              {me.hasPhone ? (
                <>
                  <span className="lb">联系手机</span>
                  <div className="acct">
                    <span>{me.phone}</span>
                    <span className="mu">已登录账号</span>
                  </div>
                </>
              ) : (
                <>
                  <label className="lb" htmlFor="wa-phone">
                    联系手机
                  </label>
                  <input id="wa-phone" className="input" type="tel" inputMode="numeric" placeholder="手机号" maxLength={11} value={phone} onChange={(e) => setPhone(e.target.value)} />
                </>
              )}
            </div>
            <div className="fld">
              <label className="lb" htmlFor="wa-note">
                一句话说明
              </label>
              <textarea id="wa-note" className="input" placeholder="简单说说你的情况" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <ErrorLine text={submit.isError ? errorText(submit.error) : null} />
            <div className="ffoot">
              <Link className="btn bg" to={`/apply?identity=${identity}`}>
                <Icon name="arrow_back" />
                上一步
              </Link>
              <button className="btn bp" disabled={submit.isPending} onClick={() => submit.mutate()}>
                提交申请
              </button>
            </div>
          </div>
        </div>
      </main>
    </Shell>
  )
}

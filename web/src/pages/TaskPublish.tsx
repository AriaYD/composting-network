import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PublishDone, WhoPicker } from '../components/PublishParts'
import { Shell } from '../components/Shell'
import { PARTNER_COLOR, partnerAvatar } from '../components/TaskCard'
import { ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import { useMe } from '../lib/auth'
import './task-publish.css'

type Options = { stations: { id: string; name: string; status: string; km: number | null }[] }

const TYPES = ['翻堆帮手', '厨余运送', '覆盖料收集', '活动志愿', '其他']
const REWARDS = [
  { key: 'f1', name: '肥力 +1' },
  { key: 'f3', name: '肥力 +3' },
  { key: 'perk', name: '伙伴价/优惠' },
  { key: 'free', name: '无偿互助' },
]
const CUSTOM = 'custom'
const BACK = '/community?tab=tk'

/** 设计稿 WebTaskPublish.dc.html */
export default function TaskPublish() {
  const { me } = useMe()
  const [who, setWho] = useState<string | null>(null)
  const [type, setType] = useState(0)
  const [reward, setReward] = useState(0)
  const [title, setTitle] = useState('')
  const [bad, setBad] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [custom, setCustom] = useState('')
  const [when, setWhen] = useState('')
  const [need, setNeed] = useState(2)
  const [desc, setDesc] = useState('')
  const [contact, setContact] = useState(true)
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null)
  const [err, setErr] = useState('')

  // 能很快拿到定位就带上，用来显示距离
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: false, timeout: 3000, maximumAge: 60_000 },
    )
  }, [])

  const opts = useQuery({
    queryKey: ['record-options', here?.lat ?? null, here?.lng ?? null],
    queryFn: () => api.get<Options>(here ? `/api/records/options?lat=${here.lat}&lng=${here.lng}` : '/api/records/options'),
    placeholderData: keepPreviousData,
  })
  const stations = opts.data?.stations ?? []
  const place = sel ?? stations[0]?.id ?? CUSTOM
  const station = stations.find((s) => s.id === place)
  const t = title.trim()

  const send = useMutation({
    mutationFn: () =>
      api.post('/api/tasks', {
        title: t,
        type: TYPES[type],
        stationId: station ? station.id : null,
        place: station ? '' : custom.trim(),
        timeText: when.trim(),
        need,
        reward: REWARDS[reward].key,
        description: desc.trim(),
        contactAfterClaim: contact,
        asPartnerId: who,
      }),
    onError: (e) => setErr(errorText(e)),
  })
  const submit = () => {
    if (!t) return setBad(true)
    setErr('')
    send.mutate()
  }

  if (!me) return null
  const partner = me.partners.find((p) => p.id === who)
  const placeText = station ? station.name : custom.trim()

  return (
    <Shell page="task-publish">
      <main className="wrap">
        <Link className="backl" to={BACK}>
          <Icon name="arrow_back" />
          返回任务
        </Link>
        {send.isSuccess ? (
          <PublishDone title={t} to={BACK} text="回到任务列表" />
        ) : (
          <>
            <h1 className="h1" style={{ marginBottom: 18 }}>
              发布任务
            </h1>
            <div className="tp">
              <div>
                <div className="card fsec">
                  <span className="lb">发布身份</span>
                  <WhoPicker me={me} value={who} onChange={setWho} />
                  <label className="lb" htmlFor="wt-title">
                    任务标题 <i>*</i>
                  </label>
                  <input
                    id="wt-title"
                    className={bad ? 'input bad' : 'input'}
                    placeholder="例如：周末帮忙翻堆"
                    maxLength={60}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value)
                      setBad(false)
                    }}
                  />
                  {bad && (
                    <div className="err">
                      <Icon name="error" />
                      请填写任务标题
                    </div>
                  )}
                  <span className="lb">任务类型</span>
                  <div className="chips">
                    {TYPES.map((n, i) => (
                      <button type="button" key={n} className={i === type ? 'chip on' : 'chip'} onClick={() => setType(i)}>
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="card fsec">
                  <div className="g3">
                    <div className="full">
                      <label className="lb" htmlFor="wt-place">
                        地点
                      </label>
                      <div className="sel">
                        <select id="wt-place" value={place} onChange={(e) => setSel(e.target.value)}>
                          {stations.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.km === null ? s.name : `${s.name}（距你 ${s.km} km）`}
                            </option>
                          ))}
                          <option value={CUSTOM}>自定义地址…</option>
                        </select>
                        <Icon name="expand_more" />
                      </div>
                      {!station && <input className="input" style={{ marginTop: 8 }} aria-label="自定义地址" maxLength={60} value={custom} onChange={(e) => setCustom(e.target.value)} />}
                    </div>
                    <div>
                      <label className="lb" htmlFor="wt-time">
                        时间
                      </label>
                      <input id="wt-time" className="input" placeholder="12-06 周六 09:00" maxLength={40} value={when} onChange={(e) => setWhen(e.target.value)} />
                    </div>
                    <div>
                      <label className="lb" htmlFor="wt-n">
                        需要人数
                      </label>
                      <input id="wt-n" className="input" type="number" min={1} max={99} value={need} onChange={(e) => setNeed(Math.min(99, Math.max(1, parseInt(e.target.value, 10) || 1)))} />
                    </div>
                  </div>
                  <span className="lb">回报</span>
                  <div className="chips">
                    {REWARDS.map((r, i) => (
                      <button type="button" key={r.key} className={i === reward ? 'chip on' : 'chip'} onClick={() => setReward(i)}>
                        {r.name}
                      </button>
                    ))}
                  </div>
                  <label className="lb" htmlFor="wt-desc">
                    任务说明
                  </label>
                  <textarea id="wt-desc" className="input" placeholder="要做什么、带什么、注意什么" maxLength={500} value={desc} onChange={(e) => setDesc(e.target.value)} />
                  <div className="sw">
                    <span id="wt-contact-l">领取后才显示我的联系方式</span>
                    <button type="button" className={contact ? 'tg on' : 'tg'} role="switch" aria-checked={contact} aria-labelledby="wt-contact-l" onClick={() => setContact(!contact)} />
                  </div>
                </div>
                <ErrorLine text={err} />
                <div className="acts">
                  <Link className="btn bg" to={BACK}>
                    取消
                  </Link>
                  <button className="btn bp" disabled={send.isPending} onClick={submit}>
                    提交审核
                  </button>
                </div>
              </div>
              <aside className="prev">
                <div className="cap">
                  <Icon name="visibility" />
                  预览
                </div>
                <div className="card">
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <span className={t ? 'pt' : 'pt ph'}>{t || '任务标题'}</span>
                    <span className="tag t-o">{REWARDS[reward].name}</span>
                  </div>
                  <div className="mu" style={{ marginTop: 4 }}>
                    {[placeText, when.trim() || '时间待定'].filter(Boolean).join(' · ')}
                  </div>
                  <div style={{ marginTop: 8, fontSize: 14.5, lineHeight: 1.65 }}>{desc.trim() || '任务说明会显示在这里'}</div>
                  <div className="row" style={{ marginTop: 14 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span className="user">
                        <span className="uav" style={{ background: partner ? PARTNER_COLOR : me.color }}>
                          {partner ? partnerAvatar(partner.name) : me.avatar}
                        </span>
                        <span className="un">{partner ? partner.name : me.nickname}</span>
                      </span>
                      <span className={partner ? 'tag t-prep' : 'tag t-run'}>{partner ? '商户' : '个人'}</span>
                    </span>
                    <span className="mu">已领 0/{need}</span>
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <span className="tag t-run">{TYPES[type]}</span>
                  </div>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </Shell>
  )
}

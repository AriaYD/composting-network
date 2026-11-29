import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PublishDone, WhoPicker } from '../components/PublishParts'
import { Shell } from '../components/Shell'
import { ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import { useMe } from '../lib/auth'
import './task-publish.css'

const BACK = '/community?tab=ev'

/** 提交前短暂尝试取一次定位，拿不到就不带坐标 */
const locate = () =>
  new Promise<{ lat: number; lng: number } | null>((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    const timer = setTimeout(() => resolve(null), 3200)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer)
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      },
      () => {
        clearTimeout(timer)
        resolve(null)
      },
      { enableHighAccuracy: false, timeout: 3000, maximumAge: 60_000 },
    )
  })

/** 发布本地活动（没有设计稿），沿用 WebTaskPublish.dc.html 的表单样式 */
export default function EventPublish() {
  const { me } = useMe()
  const [who, setWho] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [city, setCity] = useState('')
  const [district, setDistrict] = useState('')
  const [date, setDate] = useState('')
  const [when, setWhen] = useState('')
  const [desc, setDesc] = useState('')
  const [bad, setBad] = useState<'title' | 'city' | 'date' | null>(null)
  const [err, setErr] = useState('')

  const send = useMutation({
    mutationFn: async () => {
      const here = await locate()
      return api.post('/api/events', {
        title: title.trim(),
        city: city.trim(),
        district: district.trim(),
        ...(here ?? {}),
        date,
        timeText: when.trim(),
        description: desc.trim(),
        asPartnerId: who,
      })
    },
    onError: (e) => setErr(errorText(e)),
  })
  const submit = () => {
    if (!title.trim()) return setBad('title')
    if (!city.trim()) return setBad('city')
    if (!date) return setBad('date')
    setErr('')
    send.mutate()
  }
  const errLine = (k: typeof bad, text: string) =>
    bad === k && (
      <div className="err">
        <Icon name="error" />
        {text}
      </div>
    )

  if (!me) return null
  return (
    <Shell page="task-publish">
      <main className="wrap">
        <Link className="backl" to={BACK}>
          <Icon name="arrow_back" />
          返回活动
        </Link>
        {send.isSuccess ? (
          <PublishDone title={title.trim()} to={BACK} text="回到活动列表" />
        ) : (
          <>
            <h1 className="h1" style={{ marginBottom: 18 }}>
              发布本地活动
            </h1>
            <div style={{ maxWidth: 760 }}>
              <div className="card fsec">
                <span className="lb">发布身份</span>
                <WhoPicker me={me} value={who} onChange={setWho} />
                <label className="lb" htmlFor="ep-title">
                  活动标题 <i>*</i>
                </label>
                <input
                  id="ep-title"
                  className={bad === 'title' ? 'input bad' : 'input'}
                  maxLength={60}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    setBad(null)
                  }}
                />
                {errLine('title', '请填写活动标题')}
              </div>
              <div className="card fsec">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label className="lb" htmlFor="ep-city">
                      城市 <i>*</i>
                    </label>
                    <input
                      id="ep-city"
                      className={bad === 'city' ? 'input bad' : 'input'}
                      maxLength={20}
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value)
                        setBad(null)
                      }}
                    />
                    {errLine('city', '请填写城市')}
                  </div>
                  <div>
                    <label className="lb" htmlFor="ep-district">
                      区/街道
                    </label>
                    <input id="ep-district" className="input" maxLength={20} value={district} onChange={(e) => setDistrict(e.target.value)} />
                  </div>
                  <div>
                    <label className="lb" style={{ marginTop: 6 }} htmlFor="ep-date">
                      日期 <i>*</i>
                    </label>
                    <input
                      id="ep-date"
                      className={bad === 'date' ? 'input bad' : 'input'}
                      type="date"
                      value={date}
                      onChange={(e) => {
                        setDate(e.target.value)
                        setBad(null)
                      }}
                    />
                    {errLine('date', '请选择日期')}
                  </div>
                  <div>
                    <label className="lb" style={{ marginTop: 6 }} htmlFor="ep-time">
                      时间
                    </label>
                    <input id="ep-time" className="input" placeholder="周六 09:00" maxLength={40} value={when} onChange={(e) => setWhen(e.target.value)} />
                  </div>
                </div>
                <label className="lb" htmlFor="ep-desc">
                  活动说明
                </label>
                <textarea id="ep-desc" className="input" maxLength={500} value={desc} onChange={(e) => setDesc(e.target.value)} />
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
          </>
        )}
      </main>
    </Shell>
  )
}

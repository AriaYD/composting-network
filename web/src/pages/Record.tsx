import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import './record.css'

type Options = {
  stations: { id: string; name: string; status: 'running' | 'preparing'; km: number | null }[]
  containers: { key: string; name: string; factor: number }[]
}
type Done = { id: string; fertility: number; stdBuckets: number; stationName: string }
type Coords = { lat: number; lng: number }

/** 取当前位置，8 秒内拿不到（或被拒绝）返回 null */
function locate(): Promise<Coords | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    const t = setTimeout(() => resolve(null), 8500)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(t)
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      },
      () => {
        clearTimeout(t)
        resolve(null)
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    )
  })
}

/** 设计稿 WebRecord.dc.html */
export default function Record() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const loc = useLocation()
  const [params] = useSearchParams()
  const wanted = params.get('station')

  const [opts, setOpts] = useState<Options | null>(null)
  const [st, setSt] = useState('')
  const [manual, setManual] = useState(false)
  const [key, setKey] = useState('bucket')
  const [count, setCount] = useState(1)
  const [photos, setPhotos] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [photoErr, setPhotoErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<Done | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const seq = useRef(0)

  /** 定位并取可投递的站；nearest 为真时选回最近的一站 */
  const load = async (nearest: boolean) => {
    const n = ++seq.current
    const here = await locate()
    try {
      const data = await qc.fetchQuery({
        queryKey: ['record-options', here?.lat ?? null, here?.lng ?? null],
        queryFn: () => api.get<Options>(here ? `/api/records/options?lat=${here.lat}&lng=${here.lng}` : '/api/records/options'),
      })
      if (n !== seq.current) return
      setOpts(data)
      setErr('')
      const first = here ? data.stations[0] : undefined
      if (!nearest && wanted && data.stations.some((s) => s.id === wanted)) {
        setSt(wanted)
        setManual(wanted !== first?.id)
      } else if (first) {
        setSt(first.id)
        setManual(false)
      } else if (!nearest) {
        setSt('')
      }
      setKey((k) => (data.containers.some((c) => c.key === k) ? k : (data.containers[0]?.key ?? k)))
    } catch (e) {
      if (n === seq.current) setErr(errorText(e))
    }
  }

  useEffect(() => {
    void load(false)
    // 只在进入页面时定位一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stations = opts?.stations ?? []
  const containers = opts?.containers ?? []
  const cur = stations.find((s) => s.id === st)
  const factor = containers.find((c) => c.key === key)?.factor ?? 0
  const std = Math.round(factor * count * 100) / 100

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    setPhotoErr('')
    setUploading(true)
    try {
      for (const f of Array.from(files).slice(0, 3 - photos.length)) {
        const url = await api.upload(f)
        setPhotos((p) => (p.length < 3 ? [...p, url] : p))
      }
    } catch (e) {
      setPhotoErr(errorText(e))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const submit = async () => {
    if (busy || !st) return
    setBusy(true)
    setErr('')
    try {
      const r = await api.post<Done>('/api/records', { stationId: st, containerKey: key, count, photos })
      setDone(r)
      void qc.invalidateQueries({ queryKey: ['me-overview'] })
      void qc.invalidateQueries({ queryKey: ['map'] })
      void qc.invalidateQueries({ queryKey: ['rank'] })
      void qc.invalidateQueries({ queryKey: ['station'] })
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const again = () => {
    setDone(null)
    setPhotos([])
    setCount(1)
    setErr('')
    setPhotoErr('')
  }

  return (
    <Shell page="record">
      <main className="backdrop">
        <div className="lake" />
        <div className={done ? 'dim done' : 'dim'}>
          <div className="sheet" role="dialog" aria-label="记一笔">
            <div className="shead">
              <h2 className="h2">记一笔</h2>
              <a
                className="x"
                href="/"
                aria-label="关闭"
                onClick={(e) => {
                  e.preventDefault()
                  if (loc.key === 'default') navigate('/')
                  else navigate(-1)
                }}
              >
                <Icon name="close" />
              </a>
            </div>
            {!done && (
              <>
                <div className="sbody">
                  <span className="lb">堆肥站</span>
                  <div className="sel">
                    <select
                      aria-label="选择堆肥站"
                      value={st}
                      onChange={(e) => {
                        setSt(e.target.value)
                        setManual(true)
                        setErr('')
                      }}
                    >
                      {!st && (
                        <option value="" disabled hidden>
                          选择堆肥站
                        </option>
                      )}
                      {stations.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                          {s.status === 'preparing' ? '（筹备中）' : ''}
                          {s.km !== null ? ` · ${s.km} km` : ''}
                        </option>
                      ))}
                    </select>
                    <Icon name="expand_more" />
                  </div>
                  <div className="gps">
                    {cur && cur.km !== null && (
                      <>
                        <Icon name="my_location" />
                        {manual ? `距你 ${cur.km} km` : `已定位 · 最近 ${cur.km} km`}
                      </>
                    )}
                    <button onClick={() => void load(true)}>重新定位</button>
                  </div>
                  <span className="lb">
                    照片 <em>（选填）</em>
                  </span>
                  <div className="photos">
                    {photos.map((p) => (
                      <div className="ph-img" key={p} style={{ backgroundImage: `url("${p}")`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
                        <button aria-label="删除照片" onClick={() => setPhotos(photos.filter((x) => x !== p))}>
                          <Icon name="close" />
                        </button>
                      </div>
                    ))}
                    {photos.length < 3 && (
                      <button className="ph-add" disabled={uploading} onClick={() => fileRef.current?.click()}>
                        <Icon name="add_a_photo" />
                        添加
                      </button>
                    )}
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
                  </div>
                  <ErrorLine text={photoErr} />
                  <span className="lb">容器大小</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {containers.map((c) => (
                      <button key={c.key} className={c.key === key ? 'chip on' : 'chip'} onClick={() => setKey(c.key)}>
                        {c.name} ×{c.factor}
                      </button>
                    ))}
                  </div>
                  <div className="cnt">
                    <div className="step">
                      <button aria-label="减少" onClick={() => setCount(Math.max(1, count - 1))}>
                        <Icon name="remove" />
                      </button>
                      <b>{count}</b>
                      <button aria-label="增加" onClick={() => setCount(Math.min(99, count + 1))}>
                        <Icon name="add" />
                      </button>
                    </div>
                    <span className="std">= {std} 标准桶</span>
                  </div>
                  <ErrorLine text={err} />
                </div>
                <div className="sfoot">
                  <button className="btn bp" disabled={!st || busy || uploading} onClick={() => void submit()}>
                    提交这一笔
                  </button>
                  <button className="btn bg">
                    <Icon name="nfc" />
                    NFC 碰一碰（仅 Android）
                  </button>
                </div>
              </>
            )}
            {done && (
              <div className="ok">
                <div className="c">
                  <Icon name="check" />
                </div>
                <h2 className="h2">已记一笔 · 肥力 +{done.fertility}</h2>
                <div className="mu" style={{ marginTop: 6 }}>
                  {done.stationName} · {done.stdBuckets} 标准桶
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 24 }}>
                  <button className="btn bg" onClick={again}>
                    再记一笔
                  </button>
                  <Link className="btn bp" to={`/stations/${st}`}>
                    完成
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </Shell>
  )
}

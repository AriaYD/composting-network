import { useQuery } from '@tanstack/react-query'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Empty, Icon, Seg } from '../components/ui'
import { api } from '../lib/api'
import { loginPath, useMe } from '../lib/auth'
import type { UserRef } from '../lib/types'
import './map.css'

type Item = { id: string; type: 'station' | 'partner'; name: string; area: string; status: 'running' | 'preparing'; lat: number; lng: number; fertility: number; category: string }
type Rank = { person: { user: UserRef; sub: string; fertility: number }[]; partner: { id: string; name: string; sub: string; fertility: number }[] }
type Filter = 'all' | 'station' | 'partner'

const FILTERS: { key: Filter; name: string; sub: boolean }[] = [
  { key: 'all', name: '全部', sub: false },
  { key: 'station', name: '堆肥站', sub: true },
  { key: 'partner', name: '伙伴商户', sub: true },
]
const short = (name: string) => name.replace('示例·', '')
const hrefOf = (it: Item) => (it.type === 'station' ? `/stations/${it.id}` : `/partners/${it.id}`)
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10
}

/** 设计稿 WebMap.dc.html / WebMapMobile.dc.html */
export default function MapPage() {
  const { me, config } = useMe()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [menu, setMenu] = useState(false)
  const [view, setView] = useState<'map' | 'rank'>('map')
  const [sub, setSub] = useState<'person' | 'shop'>('person')
  const [q, setQ] = useState('')
  const [located, setLocated] = useState(false)
  const [toast, setToast] = useState('')

  const map = useQuery({ queryKey: ['map'], queryFn: () => api.get<{ items: Item[] }>('/api/map') })
  const rank = useQuery({ queryKey: ['rank'], queryFn: () => api.get<Rank>('/api/rank'), enabled: view === 'rank' })
  const all = useMemo(() => map.data?.items ?? [], [map.data])
  const typed = useMemo(() => all.filter((x) => filter === 'all' || x.type === filter), [all, filter])
  const kw = q.trim()
  const list = typed.filter((x) => !kw || x.name.includes(kw) || x.area.includes(kw))

  // ── 地图 ──
  const boxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const pinsRef = useRef<L.LayerGroup | null>(null)
  const meRef = useRef<L.Marker | null>(null)
  const fitted = useRef(false)

  useEffect(() => {
    if (!boxRef.current || mapRef.current || !config) return
    const m = L.map(boxRef.current, { zoomControl: false, attributionControl: true }).setView([25.75, 100.16], 11)
    L.tileLayer(config.mapTileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: config.mapTileUrl ? '' : '© OpenStreetMap' }).addTo(m)
    pinsRef.current = L.layerGroup().addTo(m)
    mapRef.current = m
    return () => {
      m.remove()
      mapRef.current = null
      fitted.current = false
    }
  }, [config])

  useEffect(() => {
    const m = mapRef.current
    const layer = pinsRef.current
    if (!m || !layer) return
    layer.clearLayers()
    for (const it of typed) {
      const cls = it.type === 'partner' ? 'pin shop' : it.status === 'preparing' ? 'pin prep' : 'pin st'
      const ch = it.type === 'partner' ? '店' : it.status === 'preparing' ? '筹' : '站'
      const note = it.type === 'partner' ? '' : it.status === 'preparing' ? '筹备中' : String(it.fertility)
      const icon = L.divIcon({ className: '', iconSize: [0, 0], html: `<span class="${cls}" style="cursor:pointer"><b>${ch}</b><span class="lbl">${esc(short(it.name))}<em>${note}</em></span></span>` })
      L.marker([it.lat, it.lng], { icon, title: it.name, keyboard: true, zIndexOffset: it.type === 'station' ? 1000 : 0 }).on('click', () => navigate(hrefOf(it))).addTo(layer)
    }
    if (!fitted.current && all.length) {
      m.fitBounds(L.latLngBounds(all.map((x) => [x.lat, x.lng] as [number, number])), { padding: m.getSize().x < 500 ? [24, 24] : [60, 60], maxZoom: 13 })
      fitted.current = true
    }
  }, [typed, all, navigate, config])

  const locate = () => {
    if (!navigator.geolocation) return setToast('无法获取当前位置')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        const m = mapRef.current
        if (m) {
          meRef.current?.remove()
          meRef.current = L.marker([here.lat, here.lng], { icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<span class="me-dot"></span>' }), interactive: false }).addTo(m)
          m.setView([here.lat, here.lng], Math.max(m.getZoom(), 12))
        }
        const nearest = all
          .filter((x) => x.type === 'station')
          .map((x) => ({ x, km: distanceKm(here, x) }))
          .sort((a, b) => a.km - b.km)[0]
        setLocated(true)
        setToast(nearest ? `已回到当前位置 · 最近：${nearest.x.name} ${nearest.km} km` : '已回到当前位置')
      },
      () => setToast('无法获取当前位置'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    )
  }

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const rows = sub === 'person' ? (rank.data?.person ?? []).map((r) => ({ key: r.user.id ?? r.user.name + r.fertility, name: r.user.name, sub: r.sub, val: r.fertility })) : (rank.data?.partner ?? []).map((r) => ({ key: r.id, name: r.name, sub: r.sub, val: r.fertility }))

  return (
    <Shell page="map">
      <main className="wrap mapw">
        <div className="filters">
          <div className="dd">
            <button className={view === 'map' ? 'chip on' : 'chip'} aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              {filter === 'all' ? '全部' : `全部 · ${FILTERS.find((f) => f.key === filter)!.name}`}
              <Icon name="expand_more" />
            </button>
            {menu && (
              <div className="menu" role="listbox" aria-label="筛选">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    className={(f.sub ? 'sub' : '') + (f.key === filter ? ' on' : '')}
                    role="option"
                    aria-selected={f.key === filter}
                    onClick={() => {
                      setFilter(f.key)
                      setMenu(false)
                      setView('map')
                    }}
                  >
                    <span className="ck">{f.key === filter ? '✓' : ''}</span>
                    {f.name}
                    <span className="n">{all.filter((y) => f.key === 'all' || y.type === f.key).length}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            className={view === 'rank' ? 'chip on' : 'chip'}
            onClick={() => {
              setView('rank')
              setMenu(false)
            }}
          >
            <Icon name="emoji_events" />
            全网荣誉榜
          </button>
          <Link className="apply" to={me ? '/apply' : loginPath('/apply')}>
            <Icon name="add" />
            申请加入
          </Link>
        </div>
        <section className="mapbox" aria-label="堆肥站地图">
          <div ref={boxRef} className="leaf" />
          {toast && <span className="toast">{toast}</span>}
          <div className="legend">
            <span>
              <i style={{ background: '#2E4B34' }} />
              运行中
            </span>
            <span>
              <i style={{ background: '#D9A441' }} />
              筹备中
            </span>
            <span>
              <i style={{ background: '#B4653A' }} />
              伙伴商户
            </span>
          </div>
          <button className={located ? 'loc on' : 'loc'} aria-label="回到当前位置" title="回到当前位置" onClick={locate}>
            <Icon name="my_location" />
          </button>
        </section>
        <div className="listbox">
          {view === 'map' ? (
            <>
              <label className="search">
                <Icon name="search" />
                <input aria-label="搜索堆肥站和伙伴商户" placeholder="搜索堆肥站、伙伴商户" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              {list.map((it) => (
                <Link key={it.id} className="item" to={hrefOf(it)}>
                  <div className="row">
                    <span className="nm">{it.name}</span>
                    <span className={it.status === 'running' ? 'tag t-run' : 'tag t-prep'}>{it.status === 'running' ? '运行中' : '筹备中'}</span>
                  </div>
                  <div className="row" style={{ marginTop: 4 }}>
                    <span className="mu">
                      {it.area} · {it.type === 'station' ? '堆肥站' : '伙伴商户'}
                    </span>
                    {it.type === 'station' && (
                      <span className="fl" title="本站所有成员贡献的肥力值总和">
                        <Icon name="eco" />
                        {it.fertility}
                        <small>肥力</small>
                      </span>
                    )}
                  </div>
                </Link>
              ))}
              {map.isError && <Empty>地图数据加载失败</Empty>}
              {map.isSuccess && list.length === 0 && <Empty>没有找到「{kw}」</Empty>}
            </>
          ) : (
            <>
              <Seg
                items={[
                  { key: 'person', name: '个人排行榜' },
                  { key: 'shop', name: '商户排行榜' },
                ]}
                value={sub}
                onChange={setSub}
                style={{ display: 'flex', marginBottom: 10 }}
                stretch
              />
              <div className="card" style={{ padding: '4px 16px' }}>
                {rows.map((r, i) => (
                  <div className="rk" key={r.key}>
                    <span className={i < 3 ? `no g${i + 1}` : 'no'}>{i + 1}</span>
                    <span className="nm2">
                      {r.name}
                      <small>{r.sub}</small>
                    </span>
                    <span className="val">{r.val} 肥力</span>
                  </div>
                ))}
                {rank.isError && <Empty>排行榜加载失败</Empty>}
              </div>
            </>
          )}
        </div>
      </main>
    </Shell>
  )
}

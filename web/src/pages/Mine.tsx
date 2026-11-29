import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { BadgeShelf, LedgerRows } from '../components/BadgeShelf'
import { Heatmap } from '../components/Heatmap'
import { RiceCard } from '../components/RiceCard'
import { RoleLinks, useRoleEntries } from '../components/RoleSwitch'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import { useMe, useRefreshMe } from '../lib/auth'
import { ROLE_TEXT, type LedgerRow, type Overview, type Visibility } from '../lib/types'
import './mine.css'

const VIS: { key: Visibility; name: string }[] = [
  { key: 'public', name: '公开' },
  { key: 'station', name: '仅本节点' },
  { key: 'anonymous', name: '匿名' },
]

/** 设计稿 WebMine.dc.html */
export default function Mine() {
  const { me, config } = useMe()
  const refresh = useRefreshMe()
  const roles = useRoleEntries()
  const q = useQuery({ queryKey: ['me-overview'], queryFn: () => api.get<Overview>('/api/me/overview') })
  const d = q.data
  // 「更多」翻出来的后续流水
  const [more, setMore] = useState<{ rows: LedgerRow[]; next: number | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => setMore(null), [d])

  if (!me) return null

  const patch = async (body: { visibility?: Visibility; nfcBound?: boolean }) => {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      await api.patch('/api/me', body)
      await refresh()
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      await api.post('/api/auth/logout')
      // 整页回到地图：本页在 RequireAuth 里，先刷新登录态会被带去登录页；整页跳转同时清掉缓存里的个人数据
      window.location.assign('/')
    } catch (e) {
      setErr(errorText(e))
      setBusy(false)
    }
  }

  const next = more ? more.next : (d?.nextBefore ?? null)
  const loadMore = async () => {
    if (busy || next === null) return
    setBusy(true)
    setErr('')
    try {
      const r = await api.get<Overview>(`/api/me/overview?before=${next}`)
      setMore({ rows: [...(more?.rows ?? []), ...r.records], next: r.nextBefore })
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell page="mine">
      <main className="wrap">
        <div className="mine">
          <aside className="card pc">
            <div className="big">{me.avatar}</div>
            <div className="nm">{me.nickname}</div>
            <div className="tags">
              {me.role !== 'member' && <span className="tag t-o">{ROLE_TEXT[me.role]}</span>}
              {me.stationName && <span className="tag t-run">{me.stationName.replace('示例·', '')}</span>}
              {d && <span className="tag t-run">{d.tier}</span>}
            </div>
            <div className="mu" style={{ marginTop: 8 }}>
              {me.joined} 加入
            </div>
            <div className="stats">
              <div>
                <b>{d?.stats.fertility}</b>
                <span>肥力</span>
              </div>
              <div>
                <b>{d?.stats.deliveries}</b>
                <span>投递</span>
              </div>
              <div>
                <b>{d?.stats.labors}</b>
                <span>劳作</span>
              </div>
              <div>
                <b>{d?.stats.answers}</b>
                <span>回答</span>
              </div>
            </div>
            <div className="sec">
              <div className="t">名字可见性</div>
              <div className="chips">
                {VIS.map((v) => (
                  <button key={v.key} className={v.key === me.visibility ? 'chip on' : 'chip'} onClick={() => v.key !== me.visibility && patch({ visibility: v.key })}>
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
            {roles.length > 1 && (
              <div className="sec">
                <div className="t">{config?.demoMode ? '身份切换（演示）' : '身份'}</div>
                <div className="chips">
                  <RoleLinks current="member" itemClass={(on) => (on ? 'chip on' : 'chip')} />
                </div>
              </div>
            )}
            <button className="btn bg" style={{ width: '100%', marginTop: 18 }} onClick={() => patch({ nfcBound: !me.nfcBound })}>
              <Icon name="nfc" />
              {me.nfcBound ? '解绑 NFC 成员卡' : '绑定 NFC 成员卡'}
            </button>
            <RiceCard />
            <button className="btn bg" style={{ width: '100%', marginTop: 18 }} onClick={logout}>
              退出登录
            </button>
            <ErrorLine text={err} />
          </aside>
          <div className="right">
            {q.isError && <Empty>记录加载失败</Empty>}
            {d && (
              <>
                <Heatmap data={d.heatmap} />
                <BadgeShelf badges={d.badges} />
                <div className="card">
                  <span className="h2">我的记录</span>
                  <div className="tbl" role="table">
                    <LedgerRows rows={[...d.records, ...(more?.rows ?? [])]} />
                  </div>
                  {next !== null && (
                    <button style={{ border: 0, background: 'none', color: '#2E4B34', fontSize: 13.5, cursor: 'pointer', textDecoration: 'underline', padding: 0, marginTop: 8 }} onClick={loadMore}>
                      更多
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </Shell>
  )
}

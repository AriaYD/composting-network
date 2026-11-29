import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import { useMe } from '../lib/auth'
import './profile-edit.css'

type ListItem = { stationId: string; name: string; type: 'station' | 'partner'; completeness: number; status: string }
type Image = { id: string; url: string; caption: string; isCover: boolean }
type Profile = {
  stationId: string
  type: 'station' | 'partner'
  status: 'published' | 'pending' | 'draft'
  completeness: number
  missing: string[]
  reviewComment: string
  name: string
  area: string
  showAddress: boolean
  showContact: boolean
  address: string
  contact: string
  oneLine: string
  intro: string
  tags: string[]
  guide: string[]
  warning: string
  openHours: string
  extraReject: string
  images: Image[]
  tagOptions: string[]
  blacklist: string[]
}

/** 设计稿 WebProfileEdit.dc.html */
export default function ProfileEdit() {
  const { me } = useMe()
  const { stationId } = useParams()
  const navigate = useNavigate()
  const list = useQuery({ queryKey: ['profiles'], queryFn: () => api.get<{ items: ListItem[] }>('/api/profiles'), retry: false })
  const items = list.data?.items ?? []
  const profile = useQuery({
    queryKey: ['profile', stationId],
    queryFn: () => api.get<Profile>(`/api/profiles/${stationId}`),
    enabled: !!stationId,
    retry: false,
    refetchOnWindowFocus: false,
  })

  if (!stationId && items.length) return <Navigate to={`/workbench/profiles/${items[0].stationId}`} replace />
  const none = list.isError || (list.isSuccess && items.length === 0)

  return (
    <Shell page="profile-edit">
      <main className="wrap">
        <Link className="backl" to={me?.role === 'admin' ? '/workbench/admin' : '/workbench/host'}>
          <Icon name="arrow_back" />
          返回工作台
        </Link>
        {none && <Empty>没有可以管理的站点</Empty>}
        {!none && profile.isError && <Empty>资料卡加载失败</Empty>}
        {!none && profile.data && profile.data.stationId === stationId && (
          <Editor key={stationId} profile={profile.data} items={items} onPick={(id) => navigate(`/workbench/profiles/${id}`)} />
        )}
      </main>
    </Shell>
  )
}

function Editor({ profile, items, onPick }: { profile: Profile; items: ListItem[]; onPick: (id: string) => void }) {
  const qc = useQueryClient()
  const id = profile.stationId
  const [name, setName] = useState(profile.name)
  const [area, setArea] = useState(profile.area)
  const [showAddress, setShowAddress] = useState(profile.showAddress)
  const [showContact, setShowContact] = useState(profile.showContact)
  const [oneLine, setOneLine] = useState(profile.oneLine)
  const [intro, setIntro] = useState(profile.intro)
  const [tags, setTags] = useState<string[]>(profile.tags)
  const [guide, setGuide] = useState(profile.guide.join('\n'))
  const [warning, setWarning] = useState(profile.warning)
  const [openHours, setOpenHours] = useState(profile.openHours)
  const [extraReject, setExtraReject] = useState(profile.extraReject)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(t)
  }, [toast])

  // 每个写接口都返回最新的资料卡：只用它刷新图片、完整度和状态，不覆盖还没保存的输入
  const apply = (p: Profile) => {
    qc.setQueryData(['profile', id], p)
    void qc.invalidateQueries({ queryKey: ['profiles'] })
    void qc.invalidateQueries({ queryKey: ['workbench-host'] })
    void qc.invalidateQueries({ queryKey: ['workbench-admin'] })
    void qc.invalidateQueries({ queryKey: ['admin-review'] })
  }
  const put = () =>
    api.put<Profile>(`/api/profiles/${id}`, {
      name,
      area,
      showAddress,
      showContact,
      address: profile.address,
      contact: profile.contact,
      oneLine,
      intro,
      tags: profile.tagOptions.filter((t) => tags.includes(t)),
      guide: guide
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      warning,
      openHours,
      extraReject,
    })
  const fail = (e: unknown) => {
    setToast('')
    setError(errorText(e))
  }

  const save = useMutation({
    mutationFn: put,
    onMutate: () => setError(''),
    onSuccess: (p) => {
      apply(p)
      setToast('草稿已保存')
    },
    onError: fail,
  })
  const submit = useMutation({
    mutationFn: async () => {
      apply(await put())
      return api.post<Profile>(`/api/profiles/${id}/submit`)
    },
    onMutate: () => setError(''),
    onSuccess: (p) => {
      apply(p)
      setToast('已提交审核')
    },
    onError: fail,
  })
  const addImage = useMutation({
    mutationFn: async (file: File) => api.post<Profile>(`/api/profiles/${id}/images`, { url: await api.upload(file), caption: '' }),
    onMutate: () => setError(''),
    onSuccess: apply,
    onError: fail,
  })
  const setCover = useMutation({
    mutationFn: (imageId: string) => api.post<Profile>(`/api/profiles/${id}/images/${imageId}/cover`),
    onMutate: () => setError(''),
    onSuccess: apply,
    onError: fail,
  })
  const delImage = useMutation({
    mutationFn: (imageId: string) => api.del<Profile>(`/api/profiles/${id}/images/${imageId}`),
    onMutate: () => setError(''),
    onSuccess: apply,
    onError: fail,
  })
  const busy = save.isPending || submit.isPending

  return (
    <>
      <div className="pe">
        <aside className="pside">
          <div className="card" style={{ padding: 8 }}>
            <nav className="stl" aria-label="选择站点">
              {items.map((s) => (
                <button key={s.stationId} className={s.stationId === id ? 'on' : ''} onClick={() => s.stationId !== id && onPick(s.stationId)}>
                  {s.name}
                  <span className="k">{s.type === 'station' ? '堆肥站' : '伙伴'}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className="card">
            <div className="row">
              <span className="h2">资料完整度</span>
              <b style={{ fontSize: 20, color: '#2E4B34' }}>{profile.completeness}%</b>
            </div>
            <div className="prog">
              <div style={{ width: `${profile.completeness}%` }} />
            </div>
            <div className="mu" style={{ marginTop: 8 }}>
              必填六项
            </div>
            {profile.status === 'pending' && (
              <div style={{ marginTop: 8 }}>
                <span className="tag t-prep">审核中</span>
              </div>
            )}
            {profile.reviewComment && <div style={{ marginTop: 8, fontSize: 13.5, color: '#B4653A' }}>退回意见：{profile.reviewComment}</div>}
          </div>
          <div className="acts">
            <button className="btn bg" disabled={busy} onClick={() => save.mutate()}>
              <Icon name="save" />
              保存草稿
            </button>
            <Link className="btn bg" to={`/${profile.type === 'partner' ? 'partners' : 'stations'}/${id}?preview=1`}>
              <Icon name="visibility" />
              预览前台效果
            </Link>
            <button className="btn bp" disabled={busy} onClick={() => submit.mutate()}>
              <Icon name="send" />
              提交审核
            </button>
            <ErrorLine text={error} />
          </div>
        </aside>
        <div className="fcol">
          <h1 className="h1">{profile.name}</h1>
          <section className="card">
            <span className="h2">基础信息</span>
            <div className="fg">
              <div>
                <label className="lb" htmlFor="w-name">
                  站名
                </label>
                <input id="w-name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="lb" htmlFor="w-area">
                  所在区域
                </label>
                <input id="w-area" className="input" maxLength={40} value={area} onChange={(e) => setArea(e.target.value)} />
              </div>
            </div>
            <div className="tg" style={{ marginTop: 14 }}>
              <span>精确地址对前台公开</span>
              <button className={showAddress ? 'sw on' : 'sw'} role="switch" aria-checked={showAddress} aria-label="精确地址对前台公开" onClick={() => setShowAddress(!showAddress)} />
            </div>
            <div className="tg">
              <span>联系方式对前台公开</span>
              <button className={showContact ? 'sw on' : 'sw'} role="switch" aria-checked={showContact} aria-label="联系方式对前台公开" onClick={() => setShowContact(!showContact)} />
            </div>
          </section>
          <section className="card">
            <span className="h2">介绍</span>
            <div className="fg">
              <div className="full">
                <label className="lb" htmlFor="w-one">
                  一句话介绍
                </label>
                <input id="w-one" className="input" maxLength={80} value={oneLine} onChange={(e) => setOneLine(e.target.value)} />
              </div>
              <div className="full">
                <label className="lb" htmlFor="w-intro">
                  详细介绍
                </label>
                <textarea id="w-intro" className="input" style={{ height: 96 }} maxLength={1000} value={intro} onChange={(e) => setIntro(e.target.value)} />
              </div>
              <div className="full">
                <span className="lb">亮点标签</span>
                <div className="chips">
                  {profile.tagOptions.map((t) => {
                    const on = tags.includes(t)
                    return (
                      <button key={t} className={on ? 'chip on' : 'chip'} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}>
                        {t}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </section>
          <section className="card">
            <span className="h2">图片</span>
            <div className="imgs">
              {profile.images.map((g, i) => (
                <div className="img" key={g.id}>
                  <div className={i % 2 === 1 ? 'pv b' : 'pv'} style={g.url ? { backgroundImage: `url("${g.url}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
                    {g.caption}
                  </div>
                  <div className="ft">
                    <button className={g.isCover ? 'on' : ''} onClick={() => !g.isCover && setCover.mutate(g.id)}>
                      {g.isCover ? '封面' : '设封面'}
                    </button>
                    <button onClick={() => delImage.mutate(g.id)}>删除</button>
                  </div>
                </div>
              ))}
              <button className="add" disabled={addImage.isPending} onClick={() => fileRef.current?.click()}>
                <Icon name="add_photo_alternate" />
                添加图片
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) addImage.mutate(file)
                }}
              />
            </div>
          </section>
          <section className="card">
            <span className="h2">到达指引</span>
            <div className="fg">
              <div>
                <label className="lb" htmlFor="w-guide">
                  指引（一步一行）
                </label>
                <textarea id="w-guide" className="input" style={{ height: 132 }} value={guide} onChange={(e) => setGuide(e.target.value)} />
              </div>
              <div>
                <label className="lb" htmlFor="w-warn">
                  容易走错的提醒
                </label>
                <textarea id="w-warn" className="input" style={{ height: 132 }} maxLength={200} value={warning} onChange={(e) => setWarning(e.target.value)} />
              </div>
            </div>
          </section>
          <section className="card">
            <span className="h2">投递规则</span>
            <div className="fg">
              <div>
                <label className="lb" htmlFor="w-hours">
                  开放时间
                </label>
                <input id="w-hours" className="input" maxLength={80} value={openHours} onChange={(e) => setOpenHours(e.target.value)} />
              </div>
              <div>
                <label className="lb" htmlFor="w-extra">
                  本站补充不可收
                </label>
                <input id="w-extra" className="input" maxLength={200} value={extraReject} onChange={(e) => setExtraReject(e.target.value)} />
              </div>
              <div className="full">
                <span className="lb">全网黑名单（锁定）</span>
                <div className="chips">
                  {profile.blacklist.map((b) => (
                    <span className="chip lock" key={b}>
                      {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}

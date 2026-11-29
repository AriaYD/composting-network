import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { ErrorLine, Icon } from '../components/ui'
import { api, errorText } from '../lib/api'
import './task-publish.css'

type Block = { key: number; type: 'p'; text: string } | { key: number; type: 'img'; url: string; caption: string }

const TAGS = ['月度近况', '站点进展', '图文记录', '新伙伴']
const BACK = '/feed?tab=news'
const THUMB: CSSProperties = { display: 'block', width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }
const TEXT_BTN: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 2, border: 0, background: 'none', padding: 0, color: '#B4653A', fontSize: 13, cursor: 'pointer' }

/** 选一张图片并上传，传完把地址交给 onDone */
function ImagePicker({ url, onDone, onError }: { url: string; onDone: (url: string) => void; onError: (text: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    onError('')
    try {
      onDone(await api.upload(file))
    } catch (e) {
      onError(errorText(e))
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <>
      {url && <img style={THUMB} src={url} alt="" />}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" className="chip" disabled={busy} onClick={() => ref.current?.click()}>
        <Icon name="add_photo_alternate" />
        {url ? '更换图片' : '上传图片'}
      </button>
    </>
  )
}

/** 写近况（管理员，没有设计稿），沿用 WebTaskPublish.dc.html 的表单样式 */
export default function NewsPublish() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const nextKey = useRef(1)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [tag, setTag] = useState(0)
  const [coverUrl, setCoverUrl] = useState('')
  const [coverCaption, setCoverCaption] = useState('')
  const [blocks, setBlocks] = useState<Block[]>([{ key: 0, type: 'p', text: '' }])
  const [bad, setBad] = useState(false)
  const [err, setErr] = useState('')

  const patch = (key: number, v: Partial<{ text: string; url: string; caption: string }>) => setBlocks((bs) => bs.map((b) => (b.key === key ? ({ ...b, ...v } as Block) : b)))
  const add = (type: 'p' | 'img') => setBlocks((bs) => [...bs, type === 'p' ? { key: nextKey.current++, type, text: '' } : { key: nextKey.current++, type, url: '', caption: '' }])

  const send = useMutation({
    mutationFn: (body: unknown[]) => api.post<{ id: string }>('/api/news', { title: title.trim(), summary: summary.trim(), tag: TAGS[tag], coverUrl, coverCaption: coverCaption.trim(), body }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ['news'] })
      navigate(`/feed/news/${r.id}`)
    },
    onError: (e) => setErr(errorText(e)),
  })
  const submit = () => {
    if (!title.trim()) return setBad(true)
    const body = blocks.flatMap((b): { type: string; text?: string; url?: string; caption?: string }[] => (b.type === 'p' ? (b.text.trim() ? [{ type: 'p', text: b.text.trim() }] : []) : b.url ? [{ type: 'img', url: b.url, caption: b.caption.trim() }] : []))
    if (!body.some((b) => b.type === 'p')) return setErr('请填写正文')
    setErr('')
    send.mutate(body)
  }

  return (
    <Shell page="task-publish">
      <main className="wrap">
        <Link className="backl" to={BACK}>
          <Icon name="arrow_back" />
          返回动态
        </Link>
        <h1 className="h1" style={{ marginBottom: 18 }}>
          写近况
        </h1>
        <div style={{ maxWidth: 760 }}>
          <div className="card fsec">
            <label className="lb" htmlFor="np-title">
              标题 <i>*</i>
            </label>
            <input
              id="np-title"
              className={bad ? 'input bad' : 'input'}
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
                请填写标题
              </div>
            )}
            <label className="lb" htmlFor="np-summary">
              摘要
            </label>
            <textarea id="np-summary" className="input" style={{ height: 80 }} maxLength={200} value={summary} onChange={(e) => setSummary(e.target.value)} />
            <span className="lb">标签</span>
            <div className="chips">
              {TAGS.map((n, i) => (
                <button type="button" key={n} className={i === tag ? 'chip on' : 'chip'} onClick={() => setTag(i)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="card fsec">
            <div className="row">
              <span className="lb" style={{ margin: 0 }}>
                封面
              </span>
              {coverUrl && (
                <button type="button" style={TEXT_BTN} onClick={() => setCoverUrl('')}>
                  <Icon name="close" style={{ fontSize: 16 }} />
                  移除
                </button>
              )}
            </div>
            <div style={{ marginTop: 8 }}>
              <ImagePicker url={coverUrl} onDone={setCoverUrl} onError={setErr} />
            </div>
            <label className="lb" htmlFor="np-cap">
              图注
            </label>
            <input id="np-cap" className="input" maxLength={40} value={coverCaption} onChange={(e) => setCoverCaption(e.target.value)} />
          </div>
          <div className="card fsec">
            <span className="lb">
              正文 <i>*</i>
            </span>
            {blocks.map((b) => (
              <div key={b.key} style={{ marginBottom: 14 }}>
                <div className="row" style={{ marginBottom: 6 }}>
                  <span className="mu">{b.type === 'p' ? '段落' : '图片'}</span>
                  <button type="button" style={TEXT_BTN} onClick={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))}>
                    <Icon name="close" style={{ fontSize: 16 }} />
                    移除
                  </button>
                </div>
                {b.type === 'p' ? (
                  <textarea className="input" aria-label="段落" maxLength={2000} value={b.text} onChange={(e) => patch(b.key, { text: e.target.value })} />
                ) : (
                  <>
                    <ImagePicker url={b.url} onDone={(url) => patch(b.key, { url })} onError={setErr} />
                    <input className="input" style={{ marginTop: 8 }} aria-label="图注" placeholder="图注" maxLength={40} value={b.caption} onChange={(e) => patch(b.key, { caption: e.target.value })} />
                  </>
                )}
              </div>
            ))}
            <div className="chips">
              <button type="button" className="chip" onClick={() => add('p')}>
                ＋ 段落
              </button>
              <button type="button" className="chip" onClick={() => add('img')}>
                ＋ 图片
              </button>
            </div>
          </div>
          <ErrorLine text={err} />
          <div className="acts">
            <Link className="btn bg" to={BACK}>
              取消
            </Link>
            <button className="btn bp" disabled={send.isPending} onClick={submit}>
              发布
            </button>
          </div>
        </div>
      </main>
    </Shell>
  )
}

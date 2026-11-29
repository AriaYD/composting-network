import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { ApiError, api, errorText } from '../lib/api'
import { useRequireLogin } from '../lib/auth'
import { type NewsItem, toneBg } from './Feed'
import './feed-post.css'

type Block = { type: 'p'; text: string } | { type: 'img'; url: string; caption: string }
type Post = NewsItem & { body: Block[]; likes: number; liked: boolean; rice: { postUrl: string } | null }

const IMG = { padding: 0, width: '100%', objectFit: 'cover' } as const

/** 设计稿 WebFeedPost.dc.html */
export default function FeedPost() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const requireLogin = useRequireLogin()
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState('')
  const key = ['news', id]

  // 每次进入页面只取一次（接口会给阅读数加 1）
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Post>(`/api/news/${id}`), staleTime: Infinity, gcTime: 0, refetchOnReconnect: false })
  const like = useMutation({
    mutationFn: () => api.post<{ liked: boolean; likes: number }>(`/api/news/${id}/like`),
    onSuccess: (r) => qc.setQueryData<Post>(key, (old) => (old ? { ...old, ...r } : old)),
    onError: (e) => setErr(errorText(e)),
  })
  const p = q.data

  const share = async () => {
    if (!p) return
    if (navigator.share) {
      try {
        await navigator.share({ title: p.title, url: location.href })
      } catch {
        // 用户取消分享
      }
      return
    }
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setErr('复制失败')
    }
  }

  return (
    <Shell page="feed-post">
      <main className="wrap">
        <article className="art">
          <Link className="backl" to="/feed?tab=news">
            <Icon name="arrow_back" />
            返回动态
          </Link>
          {q.isError && <Empty>{q.error instanceof ApiError && q.error.status !== 404 ? '近况加载失败' : '没有这篇近况'}</Empty>}
          {p && (
            <>
              <div>
                <span className="tag t-o">{p.tag}</span>
              </div>
              <h1>{p.title}</h1>
              <div className="byline">
                <span className="uav" style={{ background: p.author.color }}>
                  {p.author.avatar}
                </span>
                管理员·{p.author.name} · {p.date} · {p.views} 阅读
              </div>
              <figure className="fig">
                {p.coverUrl ? (
                  <>
                    <img className="ph-img" style={IMG} src={p.coverUrl} alt={p.coverCaption} />
                    {p.coverCaption && <figcaption>{p.coverCaption}</figcaption>}
                  </>
                ) : (
                  <div className="ph-img" style={{ background: toneBg(p.coverTone) }}>
                    {p.coverCaption}
                  </div>
                )}
              </figure>
              {p.body.map((b, i) =>
                b.type === 'p' ? (
                  <p className="b" key={i}>
                    {b.text}
                  </p>
                ) : (
                  <figure className="fig" key={i}>
                    {b.url ? <img className="ph-img" style={{ ...IMG, height: 300 }} src={b.url} alt={b.caption} /> : <div className="ph-img" style={{ background: toneBg(p.coverTone + i), height: 300 }} />}
                    {b.caption && <figcaption>{b.caption}</figcaption>}
                  </figure>
                ),
              )}
              <div className="acts">
                <button
                  className="btn bg"
                  disabled={like.isPending}
                  onClick={() => {
                    if (!requireLogin()) return
                    setErr('')
                    like.mutate()
                  }}
                >
                  <Icon name={p.liked ? 'favorite' : 'favorite_border'} />
                  {p.liked ? `已点赞 ${p.likes}` : `点赞 ${p.likes}`}
                </button>
                <button className="btn bg" onClick={share}>
                  <Icon name="share" />
                  {copied ? '链接已复制' : '转发给邻居'}
                </button>
                {p.rice && (
                  <a className="btn bg" href={p.rice.postUrl} target="_blank" rel="noopener">
                    <Icon name="open_in_new" />
                    在稻米社区查看
                  </a>
                )}
                <Link className="btn bp" to="/feed">
                  <Icon name="event" />
                  去看本月活动
                </Link>
              </div>
              <ErrorLine text={err} />
            </>
          )}
        </article>
      </main>
    </Shell>
  )
}

import { Link } from 'react-router-dom'
import type { Me } from '../lib/types'
import { Icon } from './ui'

/** 设计稿 WebTaskPublish.dc.html 的「发布身份」卡片组；value 为 null 表示个人，否则是商户 id */
export function WhoPicker({ me, value, onChange }: { me: Me; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="who">
      <button type="button" className={value === null ? 'on' : ''} onClick={() => onChange(null)}>
        <Icon name="person" />
        <span>
          <b>个人</b>
          <small>{me.nickname}</small>
        </span>
      </button>
      {me.partners.map((p) => (
        <button type="button" key={p.id} className={value === p.id ? 'on' : ''} onClick={() => onChange(p.id)}>
          <Icon name="storefront" />
          <span>
            <b>商户</b>
            <small>{p.name}</small>
          </span>
        </button>
      ))}
    </div>
  )
}

/** 设计稿 WebTaskPublish.dc.html 的提交成功状态 */
export function PublishDone({ title, to, text }: { title: string; to: string; text: string }) {
  return (
    <div className="card done" style={{ maxWidth: 640, margin: '20px auto 0' }}>
      <div className="c">
        <Icon name="check" />
      </div>
      <h1 className="h1">已提交，等待审核</h1>
      <div className="mu" style={{ marginTop: 8, fontSize: 14.5 }}>
        「{title}」
      </div>
      <Link className="btn bp" style={{ marginTop: 26 }} to={to}>
        {text}
      </Link>
    </div>
  )
}

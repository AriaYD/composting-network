import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { UserRef } from '../lib/types'

/** Material Symbols Outlined 图标，对应设计稿的 <span class="ms"> */
export function Icon({ name, className, style }: { name: string; className?: string; style?: CSSProperties }) {
  return (
    <span className={className ? `ms ${className}` : 'ms'} style={style} aria-hidden="true">
      {name}
    </span>
  )
}

/**
 * 头像 + 名字，点了进个人主页。对应设计稿的 <a class="user"><span class="uav">…</span><span class="un">…</span></a>。
 * 匿名或不可见的用户显示为「一位邻居」，不可点。
 */
export function UserLink({ user, suffix, className = 'user' }: { user: UserRef; suffix?: ReactNode; className?: string }) {
  const inner = (
    <>
      <span className="uav" style={{ background: user.color }}>
        {user.avatar}
      </span>
      <span className="un">{user.name}</span>
      {suffix}
    </>
  )
  return user.id ? (
    <Link className={className} to={`/u/${user.id}`}>
      {inner}
    </Link>
  ) : (
    <span className={className} style={{ color: '#8FA08A', cursor: 'default' }}>
      {inner}
    </span>
  )
}

/** 设计稿里的 .seg 分段切换 */
export function Seg<K extends string>({ items, value, onChange, style, stretch }: { items: { key: K; name: string }[]; value: K; onChange: (k: K) => void; style?: CSSProperties; stretch?: boolean }) {
  return (
    <div className="seg" role="tablist" style={style}>
      {items.map((it) => (
        <button key={it.key} className={it.key === value ? 'on' : ''} style={stretch ? { flex: 1 } : undefined} role="tab" aria-selected={it.key === value} onClick={() => onChange(it.key)}>
          {it.name}
        </button>
      ))}
    </div>
  )
}

/** 接口出错时的提示行，沿用设计稿登录页的 .err 样式 */
export function ErrorLine({ text }: { text: string | null | undefined }) {
  if (!text) return null
  return (
    <div className="err" role="alert" style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#B4653A', fontSize: 13, marginTop: 6 }}>
      <Icon name="error" style={{ fontSize: 16 }} />
      {text}
    </div>
  )
}

/** 列表为空或加载失败时的占位，沿用设计稿的 .mu 居中样式 */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="mu" style={{ textAlign: 'center', padding: '20px 0' }}>
      {children}
    </div>
  )
}

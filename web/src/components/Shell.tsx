import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { loginPath, useMe } from '../lib/auth'
import { Icon } from './ui'

type Section = 'map' | 'feed' | 'community' | 'mine' | 'record' | null

function sectionOf(path: string): Section {
  if (path === '/' || path.startsWith('/stations') || path.startsWith('/partners') || path.startsWith('/apply')) return 'map'
  if (path.startsWith('/feed') || path.startsWith('/activities')) return 'feed'
  if (path.startsWith('/community') || path.startsWith('/tasks') || path.startsWith('/u/')) return 'community'
  if (path.startsWith('/mine') || path.startsWith('/workbench')) return 'mine'
  if (path.startsWith('/record')) return 'record'
  return null
}

/**
 * 页面外壳，对应设计稿每个 Web 页面里相同的 <header class="top"> 和 <nav class="mtab">。
 * ≥768px 显示顶部导航，<768px 显示底部 5 键导航（由 shell.css 的媒体查询切换）。
 * page 是页面的样式作用域名，对应 pages/<page>.css 里的 .pg-<page>。
 */
export function Shell({ page, children }: { page: string; children: ReactNode }) {
  const { me } = useMe()
  const loc = useLocation()
  const on = sectionOf(loc.pathname)
  const cls = (s: Section) => (on === s ? 'on' : undefined)
  const cur = (s: Section) => (on === s ? ('page' as const) : undefined)
  // 未登录点「记一笔」先到登录页，登录后直接进入记一笔
  const record = me ? '/record' : loginPath('/record')
  const mine = me ? '/mine' : loginPath('/mine')

  return (
    <div className={`app pg-${page}`}>
      <header className="top">
        <div className="in">
          <Link className="brand" to="/">
            <span className="logo">
              <Icon name="eco" />
            </span>
            孢子堆肥网络
          </Link>
          <nav className="mainnav" aria-label="主导航">
            <Link to="/" className={cls('map')} aria-current={cur('map')}>
              <Icon name="map" />
              地图
            </Link>
            <Link to="/feed" className={cls('feed')} aria-current={cur('feed')}>
              <Icon name="filter_vintage" />
              动态
            </Link>
            <Link to="/community" className={cls('community')} aria-current={cur('community')}>
              <Icon name="groups" />
              社区
            </Link>
          </nav>
          <div className="act">
            <Link className="rec" to={record}>
              <Icon name="add" />
              记一笔
            </Link>
            <Link className="me" to={mine} aria-label="我的">
              {me ? (
                <>
                  <span className="av">{me.avatar}</span>
                  <span className="nm">{me.nickname}</span>
                </>
              ) : (
                <>
                  <span className="av">
                    <Icon name="person" />
                  </span>
                  <span className="nm">登录</span>
                </>
              )}
            </Link>
          </div>
        </div>
      </header>
      {children}
      <nav className="mtab" aria-label="底部导航">
        <Link to="/" className={cls('map')} aria-current={cur('map')}>
          <Icon name="map" />
          地图
        </Link>
        <Link to="/feed" className={cls('feed')} aria-current={cur('feed')}>
          <Icon name="filter_vintage" />
          动态
        </Link>
        <Link to={record} className="ctr">
          <span className="cb">
            <Icon name="add" />
          </span>
          记一笔
        </Link>
        <Link to="/community" className={cls('community')} aria-current={cur('community')}>
          <Icon name="groups" />
          社区
        </Link>
        <Link to={mine} className={cls('mine')} aria-current={cur('mine')}>
          <Icon name="person" />
          我的
        </Link>
      </nav>
    </div>
  )
}

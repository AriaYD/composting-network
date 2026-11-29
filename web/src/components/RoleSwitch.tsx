import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useMe, useRefreshMe } from '../lib/auth'
import { ROLE_TEXT, type Role } from '../lib/types'

const PATHS: Record<Role, string> = { member: '/mine', host: '/workbench/host', expert: '/workbench/expert', admin: '/workbench/admin' }
const ORDER: Role[] = ['member', 'host', 'expert', 'admin']

/** 当前用户能看到的身份入口：演示模式下四种都有；否则只有「成员」和自己的角色 */
export function useRoleEntries(): Role[] {
  const { me, config } = useMe()
  if (!me) return []
  if (config?.demoMode) return ORDER
  return me.role === 'member' ? ['member'] : ['member', me.role]
}

/**
 * 设计稿里的身份切换：WebMine 用 <a class="chip">，工作台页用 <nav class="seg"><a>。
 * current 是当前页面对应的身份；itemClass 决定每一项的 className（on 表示当前项）。
 * 演示模式下点击会真的切换账号角色（权限仍由服务端校验），再进入对应的工作台。
 */
export function RoleLinks({ current, itemClass }: { current: Role; itemClass: (on: boolean) => string | undefined }) {
  const { me, config } = useMe()
  const entries = useRoleEntries()
  const refresh = useRefreshMe()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const go = async (role: Role) => {
    if (busy || !me) return
    if (config?.demoMode && role !== 'member' && me.role !== role) {
      setBusy(true)
      try {
        await api.post('/api/demo/role', { role })
        await refresh()
      } finally {
        setBusy(false)
      }
    }
    navigate(PATHS[role])
  }

  return (
    <>
      {entries.map((role) => (
        <a
          key={role}
          href={PATHS[role]}
          className={itemClass(role === current)}
          aria-current={role === current ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault()
            void go(role)
          }}
        >
          {ROLE_TEXT[role]}
        </a>
      ))}
    </>
  )
}

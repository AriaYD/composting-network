import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from './api'
import type { MeResponse, Role } from './types'

export function useMe() {
  const q = useQuery({ queryKey: ['me'], queryFn: () => api.get<MeResponse>('/api/me'), staleTime: 60_000 })
  return { me: q.data?.user ?? null, config: q.data?.config ?? null, loading: q.isLoading }
}

export const loginPath = (next: string) => `/login?next=${encodeURIComponent(next)}`

/** 需要登录的操作：已登录返回 true；未登录跳到登录页，登录后回到 next（默认当前页） */
export function useRequireLogin() {
  const { me } = useMe()
  const navigate = useNavigate()
  const loc = useLocation()
  return (next?: string) => {
    if (me) return true
    navigate(loginPath(next ?? loc.pathname + loc.search))
    return false
  }
}

/** 需要登录（可限定角色）的页面 */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { me, loading } = useMe()
  const loc = useLocation()
  if (loading) return null
  if (!me) return <Navigate to={loginPath(loc.pathname + loc.search)} replace />
  if (roles && !roles.includes(me.role)) return <Navigate to="/mine" replace />
  return <>{children}</>
}

export function useRefreshMe() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['me'] })
}

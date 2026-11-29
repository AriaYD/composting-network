// 与 docs/API.md 对应的公共类型

export type Role = 'member' | 'host' | 'expert' | 'admin'
export type Visibility = 'public' | 'station' | 'anonymous'

/** 界面上出现的任何用户；id 为 null 表示不可点开，名字显示为「一位邻居」 */
export type UserRef = { id: string | null; name: string; avatar: string; color: string }

export type Me = {
  id: string
  nickname: string
  avatar: string
  color: string
  role: Role
  title: string
  visibility: Visibility
  phone: string
  hasPhone: boolean
  stationId: string | null
  stationName: string
  hostStationIds: string[]
  partnerIds: string[]
  partners: { id: string; name: string }[]
  nfcBound: boolean
  joined: string
}

export type Config = { demoMode: boolean; riceRate: number; riceEnabled: boolean; mapTileUrl: string }
export type MeResponse = { user: Me | null; config: Config }

export type Badge = { id: string; name: string; icon: string; rule: string; current: number; target: number; earned: boolean }
export type LedgerRow = { id: string; date: string; text: string; station: string; amount: number; source: 'delivery' | 'task' | 'exchange' | 'honor' }
export type Overview = {
  stats: { fertility: number; deliveries: number; labors: number; answers: number }
  tier: string
  heatmap: { date: string; value: number }[]
  badges: Badge[]
  records: LedgerRow[]
  nextBefore: number | null
}

export const ROLE_TEXT: Record<Role, string> = { member: '成员', host: '主理人', expert: '专家', admin: '管理员' }

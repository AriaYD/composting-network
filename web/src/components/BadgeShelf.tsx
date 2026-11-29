import type { Badge, LedgerRow } from '../lib/types'
import { Icon } from './ui'

/** 徽章架卡片，对应设计稿 WebMine / WebProfile 里相同的那张卡 */
export function BadgeShelf({ badges }: { badges: Badge[] }) {
  return (
    <div className="card">
      <div className="row">
        <span className="h2">徽章架</span>
        <span className="mu">
          {badges.filter((b) => b.earned).length}/{badges.length}
        </span>
      </div>
      <div className="badges">
        {badges.map((b) => (
          <div key={b.id} className={b.earned ? 'bdg' : 'bdg off'} title={b.name}>
            <span className="ic">
              <Icon name={b.icon} />
            </span>
            {b.name}
          </div>
        ))}
      </div>
    </div>
  )
}

/** 肥力流水表的行，WebMine「我的记录」和 WebProfile「TA 的记录」共用 */
export function LedgerRows({ rows }: { rows: LedgerRow[] }) {
  return (
    <>
      <div className="tr th" role="row">
        <span role="columnheader">日期</span>
        <span role="columnheader">事项</span>
        <span className="st" role="columnheader">
          站点
        </span>
        <span className="pt" role="columnheader">
          肥力
        </span>
      </div>
      {rows.map((r) => (
        <div className="tr" role="row" key={r.id}>
          <span className="mu" role="cell">
            {r.date.slice(5)}
          </span>
          <span role="cell">{r.text}</span>
          <span className="st mu" role="cell">
            {r.station}
          </span>
          <span className="pt" role="cell">
            {r.amount > 0 ? `+${r.amount}` : r.amount < 0 ? r.amount : ''}
          </span>
        </div>
      ))}
    </>
  )
}

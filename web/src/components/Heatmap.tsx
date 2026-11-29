import { useEffect, useRef } from 'react'

const DAY = 86_400_000
const WEEKS = 52

/** 肥力热力图卡片，对应设计稿 WebMine / WebProfile 里相同的那张卡：近一年，52 周 × 7 天，最后一格是今天（北京时间） */
export function Heatmap({ data }: { data: { date: string; value: number }[] }) {
  // 卡片比 52 周窄时，默认滚到最右边，让最近的日期可见
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth
  }, [data])
  const byDate = new Map(data.map((d) => [d.date, d.value]))
  // 北京时间的今天，按 UTC 零点对齐后做日期加减
  const today = Date.parse(`${new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)}T00:00:00Z`)
  const start = today - (WEEKS * 7 - 1) * DAY
  const weeks = Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(start + (w * 7 + d) * DAY).toISOString().slice(0, 10)
      const value = byDate.get(date) ?? 0
      const lv = Math.min(4, Math.max(0, Math.round(value)))
      return { date, cls: lv ? `l${lv}` : '', tip: value > 0 ? `${value} 肥力` : '无记录' }
    }),
  )
  // 月份刻度：从起始月起每两个月一个，最后一个是当前月（与设计稿的 7 个刻度一致）
  const m0 = new Date(start).getUTCMonth()
  const months = [...Array.from({ length: 6 }, (_, i) => ((m0 + i * 2) % 12) + 1), new Date(today).getUTCMonth() + 1]

  return (
    <div className="card">
      <div className="row">
        <span className="h2">肥力热力图</span>
        <span className="mu">近一年</span>
      </div>
      <div className="hmw" ref={box}>
        <div className="months">
          {months.map((m, i) => (
            <span key={i}>{m}月</span>
          ))}
        </div>
        <div className="hm" role="img" aria-label="近一年每日肥力热力图">
          {weeks.map((days, w) => (
            <div className="col" key={w}>
              {days.map((d) => (
                <i key={d.date} className={d.cls} title={d.tip} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="legend">
        少
        <i style={{ background: '#EDEBE4' }} />
        <i style={{ background: '#CFE0C8' }} />
        <i style={{ background: '#93B489' }} />
        <i style={{ background: '#5C8455' }} />
        <i style={{ background: '#2E4B34' }} />
        多
      </div>
    </div>
  )
}

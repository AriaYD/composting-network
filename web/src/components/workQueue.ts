import { useRef, useState } from 'react'

/**
 * 工作台待办队列（设计稿 WebHost / WebExpert / WebAdmin 的 renderVals 里的 mk()）：
 * 处理完的行留在原位，按钮变成「已确认」这类文字，角标数字减一。
 * 数据重新拉取后服务端不再返回已处理的行，这里把它们留住。
 */
export function useWorkQueue<T extends { id: string }>(rows: T[] | undefined) {
  const [done, setDone] = useState<Record<string, string>>({})
  const kept = useRef(new Map<string, T>())
  const live = rows ?? []
  for (const r of live) kept.current.set(r.id, r)
  const liveIds = new Set(live.map((r) => r.id))
  const list = [...kept.current.values()].filter((r) => liveIds.has(r.id) || done[r.id])
  const left = list.filter((r) => !done[r.id]).length
  return {
    list,
    left,
    /** 已处理时返回按钮上显示的文字 */
    doneText: (id: string): string | undefined => done[id],
    mark: (id: string, text: string) => setDone((d) => ({ ...d, [id]: text })),
    cntClass: left ? 'cnt' : 'cnt z',
  }
}

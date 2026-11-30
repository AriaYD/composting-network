import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, errorText } from '../lib/api'
import { ErrorLine, Icon } from './ui'

export type Plot = { row: number; col: number; rowSpan: number; colSpan: number; crop: string }

const keyOf = (p: Plot) => `${p.row}-${p.col}`
const sorted = (plots: Plot[]) => [...plots].sort((a, b) => a.row - b.row || a.col - b.col)

/**
 * 站点详情「当季种植」：4×4 的田垄。所有人可看；管理员和本站主理人可以合并、拆分格子并填写作物。
 * 样式在 pages/station.css 末尾。
 */
export function PlotGrid({ stationId, plots, canEdit }: { stationId: string; plots: Plot[]; canEdit: boolean }) {
  const qc = useQueryClient()
  const [draft, setDraft] = useState<Plot[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState('')
  const editing = draft !== null
  const shown = draft ?? plots
  const chosen = shown.filter((p) => picked.includes(keyOf(p)))
  const one = chosen.length === 1 ? chosen[0] : null

  // 选中的几块正好拼成一个矩形时才能合并
  const box = chosen.length
    ? {
        row: Math.min(...chosen.map((p) => p.row)),
        col: Math.min(...chosen.map((p) => p.col)),
        bottom: Math.max(...chosen.map((p) => p.row + p.rowSpan)),
        right: Math.max(...chosen.map((p) => p.col + p.colSpan)),
      }
    : null
  const area = chosen.reduce((n, p) => n + p.rowSpan * p.colSpan, 0)
  const canMerge = chosen.length > 1 && !!box && (box.bottom - box.row) * (box.right - box.col) === area
  const canSplit = !!one && one.rowSpan * one.colSpan > 1

  const save = useMutation({
    mutationFn: () => api.put<{ plots: Plot[] }>(`/api/stations/${encodeURIComponent(stationId)}/plots`, { plots: draft }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['station', stationId] })
      setDraft(null)
      setPicked([])
      setError('')
    },
    onError: (e) => setError(errorText(e)),
  })

  const merge = () => {
    if (!canMerge || !box || !draft) return
    const merged: Plot = { row: box.row, col: box.col, rowSpan: box.bottom - box.row, colSpan: box.right - box.col, crop: sorted(chosen).find((p) => p.crop)?.crop ?? '' }
    setDraft(sorted([...draft.filter((p) => !picked.includes(keyOf(p))), merged]))
    setPicked([keyOf(merged)])
  }

  const split = () => {
    if (!one || !draft) return
    const cells: Plot[] = []
    for (let r = one.row; r < one.row + one.rowSpan; r++) {
      for (let c = one.col; c < one.col + one.colSpan; c++) cells.push({ row: r, col: c, rowSpan: 1, colSpan: 1, crop: r === one.row && c === one.col ? one.crop : '' })
    }
    setDraft(sorted([...draft.filter((p) => keyOf(p) !== keyOf(one)), ...cells]))
    setPicked([keyOf(one)])
  }

  const setCrop = (crop: string) => {
    if (!one || !draft) return
    setDraft(draft.map((p) => (keyOf(p) === keyOf(one) ? { ...p, crop } : p)))
  }

  const toggle = (p: Plot) => setPicked(picked.includes(keyOf(p)) ? picked.filter((k) => k !== keyOf(p)) : [...picked, keyOf(p)])

  return (
    <div>
      <div className="plots" role={editing ? 'group' : 'img'} aria-label="当季种植">
        {shown.map((p) => {
          const style = { gridRow: `${p.row + 1} / span ${p.rowSpan}`, gridColumn: `${p.col + 1} / span ${p.colSpan}` }
          const cls = `plot${p.crop ? ' on' : ''}${picked.includes(keyOf(p)) ? ' sel' : ''}`
          return editing ? (
            <button key={keyOf(p)} className={cls} style={style} aria-pressed={picked.includes(keyOf(p))} onClick={() => toggle(p)}>
              {p.crop}
            </button>
          ) : (
            <div key={keyOf(p)} className={cls} style={style}>
              {p.crop}
            </div>
          )
        })}
      </div>
      {canEdit && !editing && (
        <button className="pbtn o" style={{ marginTop: 12 }} onClick={() => setDraft(plots)}>
          <Icon name="edit" />
          编辑
        </button>
      )}
      {editing && (
        <>
          <div className="ptools">
            <input aria-label="作物" placeholder="作物" maxLength={12} disabled={!one} value={one?.crop ?? ''} onChange={(e) => setCrop(e.target.value)} />
            <button className="pbtn o" disabled={!canMerge} onClick={merge}>
              合并
            </button>
            <button className="pbtn o" disabled={!canSplit} onClick={split}>
              拆分
            </button>
          </div>
          <ErrorLine text={error} />
          <div className="ptools">
            <button
              className="pbtn o"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                setDraft(null)
                setPicked([])
                setError('')
              }}
            >
              取消
            </button>
            <button className="pbtn" disabled={save.isPending} onClick={() => save.mutate()}>
              保存
            </button>
          </div>
        </>
      )}
    </div>
  )
}

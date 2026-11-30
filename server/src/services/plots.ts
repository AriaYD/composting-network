import type { Plot } from '../db/schema.js'

export const GRID = 4

/** 没编辑过的站点：4×4 共 16 个空格子 */
export function defaultPlots(): Plot[] {
  return Array.from({ length: GRID * GRID }, (_, i) => ({ row: Math.floor(i / GRID), col: i % GRID, rowSpan: 1, colSpan: 1, crop: '' }))
}

/**
 * 校验一组格子是否正好铺满 4×4：每块都在田垄范围内，互不重叠，也不留空。
 * 通过时返回按位置排序的规范结果，否则返回 null。
 */
export function normalizePlots(plots: Plot[]): Plot[] | null {
  const taken = new Set<number>()
  for (const p of plots) {
    if (p.row + p.rowSpan > GRID || p.col + p.colSpan > GRID) return null
    for (let r = p.row; r < p.row + p.rowSpan; r++) {
      for (let c = p.col; c < p.col + p.colSpan; c++) {
        const key = r * GRID + c
        if (taken.has(key)) return null
        taken.add(key)
      }
    }
  }
  if (taken.size !== GRID * GRID) return null
  return [...plots].sort((a, b) => a.row - b.row || a.col - b.col)
}

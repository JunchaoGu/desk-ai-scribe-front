/**
 * 提案卡纯展示逻辑（不涉及任何表单变更/评分）。
 * 抽出为独立模块以便单测。
 */
import type { FormOp } from '@/api'

/** 提案 ops 中是否存在无 habitId 的新增题（仅做展示判断） */
export function hasUnscoredNewQuestion(ops: FormOp[]): boolean {
  return ops.some((op) => op.op === 'add_question' && !op.question.habitId)
}

export type DiffType = 'add' | 'modify' | 'archive' | 'reorder'

export const DIFF_TYPE_META: Record<DiffType, { color: string; symbol: string }> = {
  add: { color: 'var(--success)', symbol: '+' },
  modify: { color: 'var(--warning)', symbol: '~' },
  archive: { color: 'var(--text-3)', symbol: '−' },
  reorder: { color: 'var(--info)', symbol: '↕' },
}

/** 生效时间文案 */
export function effectiveFromText(value: 'today' | 'tomorrow'): string {
  return value === 'today' ? '从今天起' : '从明天起'
}

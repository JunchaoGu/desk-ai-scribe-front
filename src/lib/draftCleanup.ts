/**
 * 本地草稿清理：删除 lifelog:draft:{date} 中早于 N 天（默认 14）的条目。
 * 应用启动时调用一次；解析失败/未知键一律跳过，绝不误删。
 */
import dayjs from 'dayjs'
import { DRAFT_KEY_PREFIX } from '@/composables/useCheckinDraft'
import { todayStr } from '@/lib/date'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** 返回删除的条目数 */
export function cleanupOldDrafts(keepDays = 14): number {
  const storage = globalThis.localStorage
  const cutoff = dayjs(todayStr()).subtract(keepDays, 'day').format('YYYY-MM-DD')
  let removed = 0
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i)
    if (!key || !key.startsWith(DRAFT_KEY_PREFIX)) continue
    const date = key.slice(DRAFT_KEY_PREFIX.length)
    if (DATE_PATTERN.test(date) && date < cutoff) {
      storage.removeItem(key)
      removed++
    }
  }
  return removed
}

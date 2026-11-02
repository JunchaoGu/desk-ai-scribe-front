/**
 * 草稿清理单测：只删 lifelog:draft:* 中早于 14 天的条目。
 * 日期一律相对 todayStr()，避免写死日历日导致跨日 flaky。
 */
import { describe, expect, it } from 'vitest'
import { cleanupOldDrafts } from '@/lib/draftCleanup'
import { DRAFT_KEY_PREFIX } from '@/composables/useCheckinDraft'
import { addDays, todayStr } from '@/lib/date'

class MemoryStorage {
  private map = new Map<string, string>()

  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }

  clear(): void {
    this.map.clear()
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null
  }

  get length(): number {
    return this.map.size
  }
}

describe('cleanupOldDrafts', () => {
  it('删除早于 14 天的草稿，保留 14 天内的草稿与其他键', () => {
    const today = todayStr()
    const storage = new MemoryStorage()
    const old1 = addDays(today, -61)
    const old2 = addDays(today, -17)
    const keep1 = addDays(today, -13)
    const keep2 = today
    storage.setItem(`${DRAFT_KEY_PREFIX}${old1}`, 'old')
    storage.setItem(`${DRAFT_KEY_PREFIX}${old2}`, 'old2')
    storage.setItem(`${DRAFT_KEY_PREFIX}${keep1}`, 'keep1')
    storage.setItem(`${DRAFT_KEY_PREFIX}${keep2}`, 'keep2')
    storage.setItem(`lifelog:chat:${old1}`, 'chat')
    storage.setItem('other-key', 'x')
    storage.setItem(`${DRAFT_KEY_PREFIX}bad-date`, 'x')
    ;(globalThis as { localStorage?: unknown }).localStorage = storage

    const removed = cleanupOldDrafts()

    expect(removed).toBe(2)
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}${old1}`)).toBeNull()
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}${old2}`)).toBeNull()
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}${keep1}`)).toBe('keep1')
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}${keep2}`)).toBe('keep2')
    expect(storage.getItem(`lifelog:chat:${old1}`)).toBe('chat')
    expect(storage.getItem('other-key')).toBe('x')
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}bad-date`)).toBe('x')
  })

  it('14 天整边界：第 14 天之前的草稿被删（保留 14 天内）', () => {
    const today = todayStr()
    const edgeKeep = addDays(today, -14)
    const edgeDel = addDays(today, -15)
    const storage = new MemoryStorage()
    storage.setItem(`${DRAFT_KEY_PREFIX}${edgeKeep}`, 'edge-keep')
    storage.setItem(`${DRAFT_KEY_PREFIX}${edgeDel}`, 'edge-del')
    ;(globalThis as { localStorage?: unknown }).localStorage = storage

    expect(cleanupOldDrafts()).toBe(1)
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}${edgeKeep}`)).toBe('edge-keep')
    expect(storage.getItem(`${DRAFT_KEY_PREFIX}${edgeDel}`)).toBeNull()
  })
})

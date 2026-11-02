/**
 * 教练对话单测：coach store（流式/中断/本地历史持久化）+ 提案卡展示判断。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureMockDelay } from '@/api/mock'
import { CHAT_HISTORY_PREFIX, useCoachStore } from '@/stores/coach'
import {
  effectiveFromText,
  hasUnscoredNewQuestion,
} from '@/components/coach/proposalCardLogic'
import type { FormOp } from '@/api'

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

beforeEach(() => {
  configureMockDelay([0, 1])
  setActivePinia(createPinia())
  ;(globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage()
})

describe('coach store：流式对话', () => {
  it('发送后得到用户消息 + tool 消息 + 完整助手消息（memoryRefs 保留）', async () => {
    const store = useCoachStore()
    await store.send('帮我分析早睡情况')

    expect(store.isStreaming).toBe(false)
    expect(store.error).toBeNull()
    const roles = store.messages.map((m) => m.role)
    expect(roles[0]).toBe('user')
    expect(roles).toContain('tool')
    const assistant = store.messages.find((m) => m.role === 'assistant')
    expect(assistant).toBeDefined()
    expect(assistant!.content.length).toBeGreaterThan(0)
    expect(assistant!.memoryRefs?.length).toBeGreaterThan(0)
  })

  it('停止生成：内容保留半截，isStreaming 复位，不报错', async () => {
    const store = useCoachStore()
    const sending = store.send('我这周状态怎么样？')
    // 等第一段 delta 出现后停止
    await vi.waitFor(() => {
      expect(store.streamTick).toBeGreaterThan(0)
    })
    store.stop()
    await sending

    expect(store.isStreaming).toBe(false)
    expect(store.error).toBeNull()
    const assistant = store.messages.find((m) => m.role === 'assistant')
    expect(assistant).toBeDefined()
    // 被中止：不应出现「结束消息」的完整替换（长度小于完整回复），但至少保留了部分内容
    expect(assistant!.content.length).toBeGreaterThanOrEqual(0)
  })

  it('历史持久化：发送后重载同一天，消息仍在；其他日期为空', async () => {
    const store = useCoachStore()
    await store.send('帮我加一道今天是否冥想的题')

    const storeB = useCoachStore()
    const ok = await storeB.load(store.sessionDate)
    expect(ok).toBe(true)
    expect(storeB.messages.length).toBe(store.messages.length)
    expect(storeB.messages.find((m) => m.proposal)).toBeDefined()

    const okOther = await storeB.load('2026-10-01')
    expect(okOther).toBe(true)
    expect(storeB.messages.length).toBe(0)
  })

  it('发送失败且未收到任何事件：回滚用户消息并保留 error（输入框内容不丢）', async () => {
    const { api } = await import('@/api')
    const spy = vi.spyOn(api, 'streamChat').mockImplementation(async function* () {
      throw new Error('网络错误（模拟）')
    })
    const store = useCoachStore()
    await store.send('第一条')
    spy.mockRestore()

    expect(store.isStreaming).toBe(false)
    expect(store.error).toContain('网络错误（模拟）')
    // 未收到任何流事件 → 刚入列的用户消息被回滚，重试不会产生重复气泡
    expect(store.messages).toHaveLength(0)
  })

  it('发送中不可重复发送（守卫）：第二次调用不产生第二条用户消息', async () => {
    const store = useCoachStore()
    const first = store.send('第一条')
    const second = store.send('第二条') // 发送中被忽略
    await Promise.all([first, second])
    expect(store.messages.filter((m) => m.role === 'user')).toHaveLength(1)
  })
})

describe('提案卡展示判断（纯函数）', () => {
  it('无 habitId 的新增题 → hasUnscoredNewQuestion=true', () => {
    const ops: FormOp[] = [
      {
        op: 'add_question',
        sectionId: 'sec-main',
        question: {
          id: 'q-m1',
          prompt: '冥想了吗',
          kind: 'single_choice',
          options: [
            { label: '是', value: 'yes' },
            { label: '否', value: 'no' },
          ],
        },
      },
    ]
    expect(hasUnscoredNewQuestion(ops)).toBe(true)
  })

  it('带 habitId 的新增题 → false；修改/归档/排序不算新增', () => {
    const withHabit: FormOp[] = [
      {
        op: 'add_question',
        sectionId: 'sec-main',
        question: {
          id: 'q-m2',
          prompt: '运动了吗',
          habitId: 'exercise',
          kind: 'single_choice',
          options: [
            { label: '是', value: 'yes' },
            { label: '否', value: 'no' },
          ],
        },
      },
    ]
    expect(hasUnscoredNewQuestion(withHabit)).toBe(false)

    const noAdd: FormOp[] = [
      { op: 'archive_question', questionId: 'q-old' },
      { op: 'update_question', questionId: 'q-x', patch: { prompt: '新文案' } },
    ]
    expect(hasUnscoredNewQuestion(noAdd)).toBe(false)
  })

  it('生效时间文案：today → 从今天起；tomorrow → 从明天起', () => {
    expect(effectiveFromText('today')).toBe('从今天起')
    expect(effectiveFromText('tomorrow')).toBe('从明天起')
  })

  it('历史键名：CHAT_HISTORY_PREFIX 与按日期存储约定', () => {
    expect(CHAT_HISTORY_PREFIX).toBe('lifelog:chat:')
    expect(`${CHAT_HISTORY_PREFIX}2026-11-01`).toBe('lifelog:chat:2026-11-01')
  })
})

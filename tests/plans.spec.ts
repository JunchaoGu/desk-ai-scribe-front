import { beforeEach, describe, expect, it } from 'vitest'
import { MockLifelogApi, configureMockDelay } from '@/api/mock'
import { parseDailyPlan, parseDailyPlanList } from '@/api/schema'
import { ApiError } from '@/api'
import type { DailyPlan } from '@/api'
import { todayStr } from '@/lib/date'

function makePlan(date: string, overrides: Partial<DailyPlan> = {}): DailyPlan {
  return { date, note: '', updatedAt: '', ...overrides }
}

describe('今日规划便签（mock + schema）', () => {
  beforeEach(() => {
    configureMockDelay([0, 0])
  })

  it('savePlan 按日期覆盖（幂等），去首尾空白后落库，updatedAt 由服务端写入', async () => {
    const api = new MockLifelogApi()
    const date = '2026-02-10'
    expect(await api.getPlan(date)).toBeNull()

    const saved = await api.savePlan(makePlan(date, { note: '  完成周报\n晚上散步 20 分钟  ' }))
    expect(saved.note).toBe('完成周报\n晚上散步 20 分钟')
    expect(saved.updatedAt).not.toBe('')
    expect(saved.date).toBe(date)

    const overwritten = await api.savePlan({ ...saved, note: '改过之后的随手记' })
    expect(overwritten.note).toBe('改过之后的随手记')

    const fetched = await api.getPlan(date)
    expect(fetched?.note).toBe('改过之后的随手记')

    const history = await api.getPlanHistory()
    expect(history.filter((item) => item.date === date)).toHaveLength(1)
  })

  it('getPlanHistory 按日期倒序返回', async () => {
    const api = new MockLifelogApi()
    await api.savePlan(makePlan('2025-03-12', { note: '十二号' }))
    await api.savePlan(makePlan('2025-03-14', { note: '十四号' }))
    await api.savePlan(makePlan('2025-03-13', { note: '十三号' }))

    const dates = (await api.getPlanHistory())
      .map((item) => item.date)
      .filter((date) => date.startsWith('2025-03'))
    expect(dates).toEqual(['2025-03-14', '2025-03-13', '2025-03-12'])
  })

  it('首次使用提供历史示例便签（不含今天）', async () => {
    const api = new MockLifelogApi()
    const today = todayStr()
    const history = await api.getPlanHistory()
    const seeded = history.filter((item) => item.note.trim() !== '')

    expect(seeded.length).toBeGreaterThanOrEqual(3)
    expect(seeded.every((item) => item.date < today)).toBe(true)
    expect(seeded.some((item) => item.note.includes('周报'))).toBe(true)
  })

  it('非法日期保存报错，不会写入历史', async () => {
    const api = new MockLifelogApi()
    await expect(api.savePlan(makePlan('2026-13-40'))).rejects.toThrow(ApiError)
    await expect(api.getPlan('2026-13-40')).rejects.toThrow(ApiError)
  })

  it('schema：单条坏便签被跳过，整体结构错误才抛错', () => {
    const valid = makePlan('2026-04-01', {
      note: '有效便签',
      updatedAt: '2026-04-01T09:00:00+08:00',
    })
    const list = parseDailyPlanList([
      valid,
      { ...valid, date: '2026-4-1' },
      { ...valid, note: 1 },
      null,
    ])
    expect(list).toHaveLength(1)
    expect(list[0]!.note).toBe('有效便签')

    expect(() => parseDailyPlan({ ...valid, date: 'not-a-date' })).toThrow()
    expect(() => parseDailyPlanList({ not: 'an array' })).toThrow()
  })
})

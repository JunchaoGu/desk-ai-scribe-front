/**
 * 目标（goals）单测：年目标月度进度（monthly）、limit 目标语义。
 * 进度值全部由 mock 端计算，前端只渲染——这里验证契约字段存在且语义正确。
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { MockLifelogApi, configureMockDelay } from '@/api/mock'
import type { Goal } from '@/api'

const YEAR_GOAL: Goal = {
  id: 'g-year-test',
  title: '年度测试目标',
  period: 'year',
  habitId: 'exercise',
  metric: 'count',
  op: 'gte',
  target: 120,
  source: 'manual',
}

beforeEach(() => {
  configureMockDelay([0, 0])
})

describe('目标：年目标月度进度', () => {
  it('年目标返回 12 个月 monthly（period 为 YYYY-MM，目标按月均分）', async () => {
    const api = new MockLifelogApi()
    await api.saveGoal(YEAR_GOAL)

    const items = await api.getGoals('year')
    const item = items.find((i) => i.goal.id === YEAR_GOAL.id)
    expect(item).toBeDefined()

    const monthly = item!.progress.monthly
    expect(monthly).toBeDefined()
    expect(monthly).toHaveLength(12)

    // 年目标 120 / 12 = 10（mock 端计算，前端只渲染）
    expect(monthly![0]!.period).toMatch(/^\d{4}-\d{2}$/)
    expect(monthly![0]!.target).toBe(10)
    for (const m of monthly!) {
      expect(m.current).toBeGreaterThanOrEqual(0)
      expect(m.target).toBe(10)
    }

    // 非年目标不带 monthly
    await api.deleteGoal(YEAR_GOAL.id)
    const after = await api.getGoals('year')
    expect(after.find((i) => i.goal.id === YEAR_GOAL.id)).toBeUndefined()
  })

  it('周目标不返回 monthly 字段', async () => {
    const api = new MockLifelogApi()
    const week = await api.getGoals('week')
    for (const item of week) {
      expect(item.progress.monthly).toBeUndefined()
    }
  })
})

describe('目标：limit 语义', () => {
  it('limit 目标（饮酒 ≤ 1 次）返回 current/target/expected/status，由 mock 计算', async () => {
    const api = new MockLifelogApi()
    const week = await api.getGoals('week')
    const alcohol = week.find((i) => i.goal.id === 'g-week-alcohol')
    expect(alcohol).toBeDefined()
    expect(alcohol!.goal.op).toBe('lte')
    expect(alcohol!.goal.metric).toBe('limit')
    expect(alcohol!.progress.current).toBeGreaterThanOrEqual(0)
    expect(alcohol!.progress.target).toBe(1)
    expect(alcohol!.progress.expected).toBeGreaterThanOrEqual(0)
    expect(['achieved', 'ahead', 'ontrack', 'behind', 'failed']).toContain(
      alcohol!.progress.status,
    )
  })

  it('周目标带 prevCurrent（上一周期对比）', async () => {
    const api = new MockLifelogApi()
    const week = await api.getGoals('week')
    expect(week.length).toBeGreaterThan(0)
    for (const item of week) {
      expect(item.progress.prevCurrent).toBeTypeOf('number')
      expect(item.progress.prevCurrent).toBeGreaterThanOrEqual(0)
    }
  })
})

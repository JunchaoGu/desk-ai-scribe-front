import { describe, expect, it } from 'vitest'
import type { Goal, GoalProgress } from '@/api'
import {
  buildBattleSummary,
  buildGoalHint,
  buildPrevReview,
  isOverLimit,
  resolveGoalBadge,
  resolveTrend,
} from '@/utils/goalPresentation'

function goal(partial: Partial<Goal> & Pick<Goal, 'id' | 'title' | 'op'>): Goal {
  return {
    period: 'week',
    metric: partial.op === 'lte' ? 'limit' : 'count',
    target: 4,
    source: 'manual',
    ...partial,
  }
}

function progress(partial: Partial<GoalProgress> & Pick<GoalProgress, 'goalId' | 'current' | 'target'>): GoalProgress {
  return {
    expected: partial.target,
    status: 'ontrack',
    periodStart: '2026-10-26',
    periodEnd: '2026-11-01',
    daysLeft: 0,
    ...partial,
  }
}

describe('goalPresentation', () => {
  it('上限已破识别为超限徽章', () => {
    const g = goal({ id: 'a', title: '每周饮酒不超过 1 次', op: 'lte', target: 1 })
    const p = progress({ goalId: 'a', current: 3, target: 1, status: 'behind', daysLeft: 2 })
    expect(isOverLimit(g, p)).toBe(true)
    expect(resolveGoalBadge(g, p).label).toBe('超限')
  })

  it('累积型失败给出无法完成解读', () => {
    const g = goal({ id: 'e', title: '每周运动至少 4 次', op: 'gte', target: 4 })
    const p = progress({
      goalId: 'e',
      current: 0,
      target: 4,
      status: 'failed',
      daysLeft: 0,
    })
    expect(buildGoalHint(g, p)).toContain('已经无法完成目标')
  })

  it('战况摘要：全部未达成 → danger', () => {
    const items = [
      {
        goal: goal({ id: 'e', title: '每周运动至少 4 次', op: 'gte', target: 4 }),
        progress: progress({ goalId: 'e', current: 0, target: 4, status: 'failed', daysLeft: 0 }),
      },
      {
        goal: goal({ id: 'a', title: '每周饮酒不超过 1 次', op: 'lte', target: 1 }),
        progress: progress({ goalId: 'a', current: 3, target: 1, status: 'failed', daysLeft: 0 }),
      },
    ]
    const summary = buildBattleSummary(items, 'week')
    expect(summary.tone).toBe('danger')
    expect(summary.achieved).toBe(0)
    expect(summary.rate).toBe(0)
    expect(summary.riskLine).toContain('超限')
  })

  it('趋势：上限型用量下降为变好', () => {
    const g = goal({ id: 'a', title: '饮酒', op: 'lte', target: 1 })
    const p = progress({ goalId: 'a', current: 1, target: 1, prevCurrent: 3 })
    expect(resolveTrend(g, p)).toBe('up')
  })

  it('上周回顾拼出对比句', () => {
    const items = [
      {
        goal: goal({ id: 'e', title: '每周运动至少 4 次', op: 'gte', target: 4 }),
        progress: progress({ goalId: 'e', current: 0, target: 4, prevCurrent: 3 }),
      },
      {
        goal: goal({ id: 'a', title: '每周饮酒不超过 1 次', op: 'lte', target: 1 }),
        progress: progress({ goalId: 'a', current: 3, target: 1, prevCurrent: 2 }),
      },
    ]
    const review = buildPrevReview(items, 'week')
    expect(review).not.toBeNull()
    expect(review!.achieved).toBe(0)
    expect(review!.compareLine).toContain('变')
  })
})

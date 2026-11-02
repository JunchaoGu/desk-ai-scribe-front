import { describe, expect, it } from 'vitest'
import { addDays } from '@/lib/date'
import {
  computeWallMarkers,
  findBestStreak,
  findBreakDates,
  findMilestones,
  inBestStreak,
} from '@/utils/wallMarkers'

describe('wallMarkers', () => {
  it('findBestStreak 取最长连续段，并列取最早', () => {
    const best = findBestStreak([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-10',
      '2026-01-11',
      '2026-01-12',
      '2026-01-13',
    ])
    expect(best).toEqual({ start: '2026-01-10', end: '2026-01-13', length: 4 })
  })

  it('findBestStreak 空集返回 null', () => {
    expect(findBestStreak([])).toBeNull()
  })

  it('findMilestones 在累计到达日打点', () => {
    const long = Array.from({ length: 105 }, (_, i) => addDays('2026-01-01', i))
    const marks = findMilestones(long, [100])
    expect(marks).toEqual([{ date: long[99], count: 100 }])
  })

  it('findBreakDates 仅在连续 ≥ minRun 后标记首个缺口', () => {
    const set = new Set(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-06'])
    const breaks = findBreakDates(set, '2026-03-01', '2026-03-07', 3)
    expect(breaks).toEqual(['2026-03-04'])
  })

  it('computeWallMarkers 汇总且 inBestStreak 正确', () => {
    const recorded = [
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-04',
      '2026-01-10',
    ]
    const markers = computeWallMarkers(recorded, '2026-01-01', '2026-01-12', 3)
    expect(markers.bestStreak?.length).toBe(4)
    expect(inBestStreak('2026-01-02', markers.bestStreak)).toBe(true)
    expect(inBestStreak('2026-01-10', markers.bestStreak)).toBe(false)
    expect(markers.breaks).toContain('2026-01-05')
  })
})

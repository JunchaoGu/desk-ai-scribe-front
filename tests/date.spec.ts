import { describe, expect, it } from 'vitest'
import { getWeekPeriod, getWeekStart } from '@/lib/date'

describe('日期工具：一周从周一开始', () => {
  it('周日归属以周一为起点的所在周', () => {
    // 2026-11-01 是周日，周起点应为 2026-10-26（周一）
    expect(getWeekStart('2026-11-01')).toBe('2026-10-26')
    // 周一自身就是周起点
    expect(getWeekStart('2026-10-26')).toBe('2026-10-26')
    // 跨年：2026-01-01 是周四，周起点应为 2025-12-29（周一）
    expect(getWeekStart('2026-01-01')).toBe('2025-12-29')
  })

  it('ISO 周编号正确', () => {
    expect(getWeekPeriod('2026-11-01')).toBe('2026-W44')
    expect(getWeekPeriod('2026-10-26')).toBe('2026-W44')
  })
})

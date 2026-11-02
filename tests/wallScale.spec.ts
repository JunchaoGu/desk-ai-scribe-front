import { describe, expect, it } from 'vitest'
import { getWallLevel } from '@/utils/wallScale'

describe('wallScale 颜色分档', () => {
  it('默认阈值分档正确，且未记录(null) 与 0 分区分', () => {
    expect(getWallLevel(null)).toBe(0) // 未记录
    expect(getWallLevel(0)).toBe(1) // 0 分 ≠ 未记录
    expect(getWallLevel(59)).toBe(1)
    expect(getWallLevel(60)).toBe(2)
    expect(getWallLevel(74)).toBe(2)
    expect(getWallLevel(75)).toBe(3)
    expect(getWallLevel(89)).toBe(3)
    expect(getWallLevel(90)).toBe(4)
    expect(getWallLevel(100)).toBe(4)
  })

  it('阈值可配置', () => {
    const thresholds = [50, 70, 85]
    expect(getWallLevel(40, thresholds)).toBe(1)
    expect(getWallLevel(50, thresholds)).toBe(2)
    expect(getWallLevel(70, thresholds)).toBe(3)
    expect(getWallLevel(85, thresholds)).toBe(4)
    expect(getWallLevel(null, thresholds)).toBe(0)
  })
})

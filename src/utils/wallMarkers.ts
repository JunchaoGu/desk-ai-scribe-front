/**
 * 打卡墙可视化标记（纯展示派生，不算官方分）。
 * 输入为已排序/未排序的已打卡日期列表与窗口边界，输出高亮区间与标记点。
 */
import { addDays } from '@/lib/date'

export type StreakRange = { start: string; end: string; length: number }

export type WallMarkers = {
  /** 历史最长连续区间（并列取最早一段） */
  bestStreak: StreakRange | null
  /** 累计打卡到达里程碑的日期（100 / 200 / …） */
  milestones: { date: string; count: number }[]
  /** 连续中断点：前一段连续 ≥ minRun 后的首个未记录日 */
  breaks: string[]
}

const MILESTONE_STEPS = [100, 200, 300, 365] as const

/** 从已打卡日期集合推算最长连续段 */
export function findBestStreak(recordedDates: Iterable<string>): StreakRange | null {
  const dates = [...new Set(recordedDates)].sort()
  if (dates.length === 0) return null

  let best: StreakRange = { start: dates[0]!, end: dates[0]!, length: 1 }
  let runStart = dates[0]!
  let runLen = 1

  for (let i = 1; i < dates.length; i++) {
    const prev = dates[i - 1]!
    const cur = dates[i]!
    if (cur === addDays(prev, 1)) {
      runLen += 1
      if (runLen > best.length) {
        best = { start: runStart, end: cur, length: runLen }
      }
    } else {
      runStart = cur
      runLen = 1
    }
  }
  return best
}

/** 累计计数到达里程碑时标记当天 */
export function findMilestones(
  recordedDates: Iterable<string>,
  steps: readonly number[] = MILESTONE_STEPS,
): { date: string; count: number }[] {
  const dates = [...new Set(recordedDates)].sort()
  const result: { date: string; count: number }[] = []
  let nextIdx = 0
  for (let i = 0; i < dates.length && nextIdx < steps.length; i++) {
    const count = i + 1
    while (nextIdx < steps.length && count === steps[nextIdx]) {
      result.push({ date: dates[i]!, count })
      nextIdx += 1
    }
  }
  return result
}

/**
 * 中断点：扫描 [rangeStart, rangeEnd]，当一段连续有记录日 ≥ minRun 后出现首个未记录日。
 * 休假日视为中断（不算有记录）。
 */
export function findBreakDates(
  recordedSet: Set<string>,
  rangeStart: string,
  rangeEnd: string,
  minRun = 3,
): string[] {
  const breaks: string[] = []
  let run = 0
  for (let d = rangeStart; d <= rangeEnd; d = addDays(d, 1)) {
    if (recordedSet.has(d)) {
      run += 1
    } else {
      if (run >= minRun) breaks.push(d)
      run = 0
    }
  }
  return breaks
}

/** 汇总墙标记 */
export function computeWallMarkers(
  recordedDates: Iterable<string>,
  rangeStart: string,
  rangeEnd: string,
  minRun = 3,
): WallMarkers {
  const set = new Set(recordedDates)
  return {
    bestStreak: findBestStreak(set),
    milestones: findMilestones(set),
    breaks: findBreakDates(set, rangeStart, rangeEnd, minRun),
  }
}

/** 日期是否落在最长连续区间内（含端点） */
export function inBestStreak(date: string, best: StreakRange | null): boolean {
  if (!best) return false
  return date >= best.start && date <= best.end
}

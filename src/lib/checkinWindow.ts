/**
 * 补卡窗口：含今天在内的最近 7 天。
 * 组件、日记忆卡与 mock 服务端共用同一规则；真实后端仍需自行校验。
 */
import { addDays, todayStr } from './date'

export const MAKEUP_WINDOW_DAYS = 7

/** 窗口起始日（含）：今天往前第 6 天 */
export function makeupWindowStart(today = todayStr()): string {
  return addDays(today, -(MAKEUP_WINDOW_DAYS - 1))
}

/** 日期是否处于补卡窗口内（含今天） */
export function isMakeupAllowed(date: string, today = todayStr()): boolean {
  return date >= makeupWindowStart(today) && date <= today
}

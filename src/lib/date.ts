/**
 * 日期工具：本项目所有日期逻辑的唯一入口。
 * 约定：日期一律 'YYYY-MM-DD' 字符串；一周从周一开始（zh-cn locale + ISO 周）。
 */
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import 'dayjs/locale/zh-cn'

dayjs.extend(isoWeek)
dayjs.locale('zh-cn')

export const DATE_FORMAT = 'YYYY-MM-DD'

/** 今天（'YYYY-MM-DD'） */
export function todayStr(): string {
  return dayjs().format(DATE_FORMAT)
}

/** 日期加减 n 天 */
export function addDays(date: string, n: number): string {
  return dayjs(date).add(n, 'day').format(DATE_FORMAT)
}

/** 所在周的周一（周起点，周一为一周第一天） */
export function getWeekStart(date: string): string {
  return dayjs(date).startOf('week').format(DATE_FORMAT)
}

/**
 * ISO 周编号，如 '2026-W44'。
 * 注意：dayjs 的 isoWeek 插件只提供 isoWeek()/isoWeekYear() 方法，
 * 不注册 'GGGG'/'WW' 格式 token（那是 Moment 的特性），故手动拼装。
 */
export function getWeekPeriod(date: string): string {
  const d = dayjs(date)
  return `${d.isoWeekYear()}-W${String(d.isoWeek()).padStart(2, '0')}`
}

/** 月编号，如 '2026-10' */
export function getMonthPeriod(date: string): string {
  return dayjs(date).format('YYYY-MM')
}

/** 星期几：1=周一 … 7=周日 */
export function getWeekday(date: string): number {
  return dayjs(date).isoWeekday()
}

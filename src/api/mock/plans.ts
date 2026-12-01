/**
 * Mock 今日规划库：内存 Map + localStorage 持久化。
 *
 * 其他 mock 数据刷新后按种子重建；规划便签是用户亲手写的内容，
 * 因此在 mock 模式下也持久化，刷新/重启后仍能回看历史。
 * 首次使用（无本地数据）会写入几天示例便签，让右侧历史下拉栏有内容可看；
 * 清除 localStorage 的 `lifelog:mock:plans` 即可重置。
 */
import dayjs from 'dayjs'
import { ApiError } from '../errors'
import { parseDailyPlan, parseDailyPlanList } from '../schema'
import type { DailyPlan } from '../types'
import { DATE_FORMAT, addDays, todayStr } from '@/lib/date'

const STORAGE_KEY = 'lifelog:mock:plans'

function nowIso(): string {
  return dayjs().format('YYYY-MM-DDTHH:mm:ss+08:00')
}

/** 首次使用时的历史示例：offset 为距今天数，note 为随手记原文 */
const SEED_PLANS: { daysAgo: number; note: string }[] = [
  {
    daysAgo: 1,
    note: '把周报收尾，晚上散步 20 分钟。\n状态比预期好，明天早点睡。',
  },
  {
    daysAgo: 2,
    note: '上午集中处理邮件，下午去健身房。\n晚饭少吃一点，睡前不刷手机。',
  },
  {
    daysAgo: 4,
    note: '读完第三章，整理了下周计划。\n先定最重要的一件事，其他顺延。',
  },
  {
    daysAgo: 6,
    note: '这周先保证每天 23:00 前躺下。\n周末补一次长距离散步。',
  },
  {
    daysAgo: 8,
    note: '换季把衣柜收拾了一遍，捐掉两袋旧衣服。\n晚上煮了汤，明天带饭。',
  },
  {
    daysAgo: 11,
    note: '和同事把下周的排期对齐了。\n留出周三下午整块时间写方案。',
  },
  {
    daysAgo: 15,
    note: '下雨没跑步，在家拉伸 20 分钟。\n睡前读了 15 页书。',
  },
  {
    daysAgo: 20,
    note: '把手机放客厅，专注看了两小时书。\n这个方法有效，继续用。',
  },
]

function createSeedPlans(): Map<string, DailyPlan> {
  const today = todayStr()
  return new Map(
    SEED_PLANS.map(({ daysAgo, note }) => {
      const date = addDays(today, -daysAgo)
      return [date, { date, note, updatedAt: `${date}T21:30:00+08:00` }]
    }),
  )
}

function loadPlans(): Map<string, DailyPlan> {
  // 测试跑在 Node（无 window），直接跳过 localStorage，避免触发实验性全局告警
  if (typeof window === 'undefined') return createSeedPlans()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedPlans()
    const plans = parseDailyPlanList(JSON.parse(raw))
    return plans.length > 0
      ? new Map(plans.map((plan) => [plan.date, plan]))
      : createSeedPlans()
  } catch {
    // 存储损坏时回到示例数据，不影响页面使用
    return createSeedPlans()
  }
}

const plans = loadPlans()

function persist(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...plans.values()]))
  } catch {
    /* 存储不可用/超限：便签仍保留在本次会话内存中 */
  }
}

function assertDate(date: string): void {
  if (dayjs(date).format(DATE_FORMAT) !== date) {
    throw new ApiError(`日期格式必须为 ${DATE_FORMAT}：${date}`)
  }
}

export function getPlan(date: string): DailyPlan | null {
  assertDate(date)
  const plan = plans.get(date)
  return plan ? parseDailyPlan({ ...plan }) : null
}

/** 保存/覆盖：内容去首尾空白，updatedAt 由「服务端」写入 */
export function savePlan(plan: DailyPlan): DailyPlan {
  assertDate(plan.date)
  const saved = parseDailyPlan({
    date: plan.date,
    note: plan.note.trim(),
    updatedAt: nowIso(),
  })
  plans.set(saved.date, saved)
  persist()
  return { ...saved }
}

/** 全部便签按日期倒序（含今天） */
export function getPlanHistory(): DailyPlan[] {
  const sorted = [...plans.values()].sort((a, b) => b.date.localeCompare(a.date))
  return parseDailyPlanList(sorted.map((plan) => ({ ...plan })))
}

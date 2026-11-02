/**
 * 目标页展示层：状态标签 / 人话解读 / 战况摘要。
 * 只基于 Goal + GoalProgress 已有字段做文案映射与聚合，不算官方分。
 */
import type { Goal, GoalProgress } from '@/api'

export type GoalVisualKind = 'accumulate' | 'limit'

/** 展示用 4 态（映射自 progress.status + 上限是否已破） */
export type GoalBadgeKind = 'ok' | 'warn' | 'danger' | 'done'

export type GoalBadge = {
  kind: GoalBadgeKind
  label: string
  color: string
}

export type TrendKind = 'up' | 'down' | 'flat' | 'none'

export type GoalScope = Goal['period'] | 'all'

const PERIOD_LABEL: Record<GoalScope, string> = {
  week: '本周',
  month: '本月',
  year: '本年',
  all: '全部',
}

const PREV_PERIOD_LABEL: Record<Goal['period'], string> = {
  week: '上周',
  month: '上月',
  year: '去年',
}

export function goalVisualKind(goal: Goal): GoalVisualKind {
  return goal.op === 'lte' ? 'limit' : 'accumulate'
}

export function periodLabel(period: GoalScope): string {
  return PERIOD_LABEL[period]
}

export function prevPeriodLabel(period: Goal['period']): string {
  return PREV_PERIOD_LABEL[period]
}

/** 上限是否已破（展示强警示；不改变服务端 status） */
export function isOverLimit(goal: Goal, progress: GoalProgress): boolean {
  return goal.op === 'lte' && progress.current > progress.target
}

export function resolveGoalBadge(goal: Goal, progress: GoalProgress): GoalBadge {
  if (progress.status === 'achieved') {
    return { kind: 'done', label: '已完成', color: 'var(--success)' }
  }
  if (isOverLimit(goal, progress) || progress.status === 'failed') {
    return {
      kind: 'danger',
      label: isOverLimit(goal, progress) ? '超限' : '失败',
      color: 'var(--error)',
    }
  }
  if (progress.status === 'behind') {
    return { kind: 'warn', label: '预警', color: 'var(--warning)' }
  }
  // ahead / ontrack
  return {
    kind: 'ok',
    label: progress.status === 'ahead' ? '领先' : '顺利',
    color: progress.status === 'ahead' ? 'var(--brand)' : 'var(--info)',
  }
}

/** 累积型：进度条填充；上限型：已用额度占比（可超过 100%） */
export function progressFillPct(goal: Goal, progress: GoalProgress): number {
  if (!progress.target) return 0
  const raw = (progress.current / progress.target) * 100
  if (goal.op === 'lte') return Math.min(160, Math.round(raw))
  return Math.min(100, Math.round(raw))
}

export function expectedTickPct(progress: GoalProgress): number {
  if (!progress.target) return 0
  return Math.min(100, Math.round((progress.expected / progress.target) * 100))
}

/**
 * 趋势：相对上一周期。
 * - 累积型：current 升高 = 变好
 * - 上限型：current 降低 = 变好
 */
export function resolveTrend(goal: Goal, progress: GoalProgress): TrendKind {
  if (progress.prevCurrent === undefined) return 'none'
  const prev = progress.prevCurrent
  const cur = progress.current
  if (cur === prev) return 'flat'
  if (goal.op === 'lte') return cur < prev ? 'up' : 'down'
  return cur > prev ? 'up' : 'down'
}

export function trendLabel(kind: TrendKind, period: Goal['period']): string {
  const prev = prevPeriodLabel(period)
  if (kind === 'up') return `比${prev}变好`
  if (kind === 'down') return `比${prev}变差`
  if (kind === 'flat') return `与${prev}持平`
  return ''
}

/** 人话解读：只拼接 progress 字段 */
export function buildGoalHint(goal: Goal, progress: GoalProgress): string {
  const period = periodLabel(goal.period)
  const { current, target, daysLeft, status } = progress

  if (goal.op === 'lte') {
    if (current > target) {
      const over = Math.round((current - target) * 10) / 10
      return `${period}已用 ${current} 次，超出上限 ${over} 次。`
    }
    if (status === 'achieved' && daysLeft === 0) {
      return `${period}控制在上限内，目标达成。`
    }
    if (daysLeft === 0) {
      return `${period}已结束，用量 ${current} / 上限 ${target}。`
    }
    return `${period}已用 ${current} / 上限 ${target}，还剩 ${daysLeft} 天，继续守住额度。`
  }

  // 累积型
  if (status === 'achieved') {
    return `${period}已完成 ${current} / ${target}，目标达成，继续保持。`
  }
  const need = Math.max(0, Math.round((target - current) * 10) / 10)
  if (daysLeft <= 0) {
    return `${period}剩余时间：0 天，已经无法完成目标。下周期可以调整难度。`
  }
  if (need <= 0) {
    return `还剩 ${daysLeft} 天，当前进度已达目标线。`
  }
  const perDay = Math.ceil((need / daysLeft) * 10) / 10
  if (status === 'behind') {
    return `还剩 ${daysLeft} 天，还需 ${need}，日均约 ${perDay}，进度偏慢，需要加快节奏。`
  }
  return `还剩 ${daysLeft} 天，还需 ${need}，日均约 ${perDay}，有机会冲刺。`
}

export type BattleSummary = {
  achieved: number
  total: number
  rate: number
  overLimitCount: number
  behindCount: number
  failedCount: number
  tone: 'success' | 'partial' | 'danger' | 'empty'
  headline: string
  riskLine: string | null
}

export function buildBattleSummary(
  items: { goal: Goal; progress: GoalProgress }[],
  period: GoalScope = 'all',
): BattleSummary {
  const total = items.length
  const periodText = periodLabel(period)
  if (total === 0) {
    return {
      achieved: 0,
      total: 0,
      rate: 0,
      overLimitCount: 0,
      behindCount: 0,
      failedCount: 0,
      tone: 'empty',
      headline: `${periodText}还没有目标，先定一个具体可打卡的小目标吧`,
      riskLine: null,
    }
  }

  const achieved = items.filter((i) => i.progress.status === 'achieved').length
  const overLimitCount = items.filter((i) => isOverLimit(i.goal, i.progress)).length
  const failedCount = items.filter((i) => i.progress.status === 'failed').length
  const behindCount = items.filter(
    (i) =>
      i.progress.status === 'behind' ||
      (i.progress.status === 'failed' && !isOverLimit(i.goal, i.progress)),
  ).length
  const rate = Math.round((achieved / total) * 100)

  let tone: BattleSummary['tone']
  let headline: string
  if (achieved === total) {
    tone = 'success'
    headline = `太棒了！${periodText}所有目标全部完成，继续稳住节奏`
  } else if (achieved > 0) {
    tone = 'partial'
    headline = `完成 ${achieved}/${total} 个目标，还有目标可以冲刺一下`
  } else {
    tone = 'danger'
    headline = `${periodText}目标暂时全部未达成，看看哪里可以调整`
  }

  const risks: string[] = []
  for (const item of items) {
    if (isOverLimit(item.goal, item.progress)) {
      risks.push(`${item.goal.title.replace(/^每周|^本月|^本年/, '')}已超限`)
    } else if (item.progress.status === 'behind' || item.progress.status === 'failed') {
      const left = item.progress.daysLeft
      risks.push(
        left <= 0
          ? `${shortTitle(item.goal.title)}进度未完成`
          : `${shortTitle(item.goal.title)}进度落后`,
      )
    }
  }
  const riskLine = risks.length > 0 ? `风险提醒：${risks.join('；')}` : null

  return {
    achieved,
    total,
    rate,
    overLimitCount,
    behindCount,
    failedCount,
    tone,
    headline,
    riskLine,
  }
}

function shortTitle(title: string): string {
  return title.replace(/每周|本月|本年/g, '').slice(0, 12)
}

export type PrevReview = {
  achieved: number
  total: number
  lines: string[]
  compareLine: string | null
}

/** 上一周期回顾：用 prevCurrent 与目标对照拼文案 */
export function buildPrevReview(
  items: { goal: Goal; progress: GoalProgress }[],
  period: Goal['period'],
): PrevReview | null {
  const withPrev = items.filter((i) => i.progress.prevCurrent !== undefined)
  if (withPrev.length === 0) return null

  const prevLabel = prevPeriodLabel(period)
  let achieved = 0
  const lines: string[] = []
  const compares: string[] = []

  for (const { goal, progress } of withPrev) {
    const prev = progress.prevCurrent!
    const hit = goal.op === 'lte' ? prev <= progress.target : prev >= progress.target
    if (hit) achieved += 1
    lines.push(`${shortTitle(goal.title)} ${prev}`)

    if (progress.current !== prev) {
      if (goal.op === 'lte') {
        compares.push(
          progress.current > prev
            ? `${shortTitle(goal.title)}变多`
            : `${shortTitle(goal.title)}变少`,
        )
      } else {
        compares.push(
          progress.current > prev
            ? `${shortTitle(goal.title)}变多`
            : `${shortTitle(goal.title)}变少`,
        )
      }
    }
  }

  return {
    achieved,
    total: withPrev.length,
    lines,
    compareLine: compares.length > 0 ? `相比${prevLabel}，${compares.join('，')}` : null,
  }
}

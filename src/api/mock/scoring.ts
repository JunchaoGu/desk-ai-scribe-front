/**
 * Mock 评分规则：答案 → 维度分/总分（仅允许存在于 mock 目录，将来由后端确定性引擎替换）。
 *
 * 规则版本 1：
 * - 每题按选项语义映射到 0-100 维度分（选项只带语义，分数只在这里产生）；
 * - 运动选了"是"但没填分钟 → 按及格线 60；填了分钟按分段直线（30 分钟及格 / 45 分钟满分）；
 * - 总分 = Σ(维度分 × 权重) / Σ权重；未记录的题不参与（维度为 null）；
 * - 全部未记录 → total 为 null（≠ 0 分）；
 * - 未满分的维度产出 deductions（中文原因），扣分 = (100 - 维度分) × 权重 / 总权重。
 */
import type { Answer, CheckinForm, DailyScore, HabitDef } from '../types'

export const MOCK_RULE_VERSION = 1

export const MOCK_HABITS: HabitDef[] = [
  { id: 'sleep', name: '早睡', icon: 'moon', direction: 'positive', weight: 0.3, enabled: true, targetLabel: '23:00 前入睡' },
  { id: 'exercise', name: '运动', icon: 'dumbbell', direction: 'positive', weight: 0.3, enabled: true, targetLabel: '每天 30 分钟' },
  { id: 'water', name: '喝水', icon: 'glass-water', direction: 'positive', weight: 0.2, enabled: true, targetLabel: '每天 8 杯' },
  { id: 'alcohol', name: '饮酒', icon: 'wine', direction: 'negative', weight: 0.1, enabled: true, targetLabel: '尽量不喝' },
  { id: 'study', name: '学习', icon: 'book-open', direction: 'positive', weight: 0.1, enabled: true, targetLabel: '每天 60 分钟' },
]

/** 选项语义 → 维度分（0-100），key 为题目 id */
const CHOICE_SCORES: Record<string, Record<string, number>> = {
  'q-sleep': { before_23: 100, '23_24': 60, '00_01': 25, after_01: 0 },
  'q-exercise': { yes: 60, no: 0 },
  'q-alcohol': { none: 100, light: 60, heavy: 0 },
  'q-water': { enough: 100, almost: 60, not_enough: 0 },
  'q-study': { none: 0, lt_1h: 60, '1_2h': 85, gt_2h: 100 },
}

/** 未满分原因（中文，用于 deductions 与反馈） */
const SCORE_REASONS: Record<string, Record<string, string>> = {
  'q-sleep': {
    '23_24': '入睡时间在 23:00–24:00',
    '00_01': '入睡时间在 00:00–01:00',
    after_01: '入睡时间晚于 01:00',
  },
  'q-exercise': { no: '当天没有运动' },
  'q-alcohol': { light: '小酌了一杯', heavy: '喝酒喝多了' },
  'q-water': { almost: '喝水离目标还差一点', not_enough: '喝水明显不够' },
  'q-study': { none: '当天没有学习', lt_1h: '学习不足 1 小时', '1_2h': '学习 1–2 小时，未达目标' },
}

function habitOf(id: string): HabitDef | undefined {
  return MOCK_HABITS.find((h) => h.id === id)
}

/** 运动维度分：是/否 + 分钟题分段直线（30 及格 / 45 满分） */
function pickExerciseScore(answers: Record<string, Answer>): { score: number; reason?: string } {
  const exercise = answers['q-exercise']?.value
  if (exercise !== 'yes') return { score: 0, reason: SCORE_REASONS['q-exercise']!.no }
  const minutes = answers['q-ex-minutes']?.value
  if (typeof minutes !== 'number') return { score: 60 } // 选了"是"未填分钟 → 及格线
  if (minutes >= 45) return { score: 100 }
  if (minutes >= 30) return { score: 60 + (40 * (minutes - 30)) / 15 }
  return { score: (60 * minutes) / 30, reason: `只运动了 ${minutes} 分钟` }
}

/**
 * 生成某天的 DailyScore。
 * 未记录维度 → byHabit 为 null 且不参与总分；全部未记录 → total 为 null。
 */
export function scoreAnswers(
  form: CheckinForm,
  answers: Record<string, Answer>,
  date: string,
  isKeyDay = false,
): DailyScore {
  const byHabit: Record<string, number | null> = {}
  for (const habit of MOCK_HABITS) byHabit[habit.id] = null

  /** habitId → 表单题 id（随表单版本变化；archived 的题不参与评分） */
  const habitQuestion: Record<string, string> = {}
  for (const section of form.sections) {
    for (const q of section.questions) {
      if (q.habitId && !q.archived) habitQuestion[q.habitId] ??= q.id
    }
  }

  const misses: { habitId: string; score: number; reason?: string }[] = []
  let weightedSum = 0
  let totalWeight = 0

  for (const habit of MOCK_HABITS) {
    if (!habit.enabled) continue
    const questionId = habitQuestion[habit.id]
    if (!questionId) continue
    const answer = answers[questionId]
    if (!answer || answer.value === null) continue // 未记录 → byHabit 保持 null，不参与

    let score: number | undefined
    let reason: string | undefined
    if (habit.id === 'exercise') {
      const picked = pickExerciseScore(answers)
      score = picked.score
      reason = picked.reason
    } else {
      const value = answer.value
      if (typeof value !== 'string') continue // 未知答案形态 → 视为未记录
      score = CHOICE_SCORES[questionId]?.[value]
      if (score !== undefined && score < 100) reason = SCORE_REASONS[questionId]?.[value]
    }
    if (score === undefined) continue // 未知选项值 → 视为未记录

    const clamped = Math.round(Math.max(0, Math.min(100, score)))
    byHabit[habit.id] = clamped
    weightedSum += clamped * habit.weight
    totalWeight += habit.weight
    if (clamped < 100) misses.push({ habitId: habit.id, score: clamped, reason })
  }

  const total = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : null
  const deductions = misses.map(({ habitId, score, reason }) => ({
    habitId,
    points:
      total === null
        ? 0
        : Math.round(((100 - score) * ((habitOf(habitId)?.weight ?? 0) / totalWeight)) * 10) / 10,
    reason: reason ?? `${habitOf(habitId)?.name ?? habitId}未达标`,
  }))

  return { date, total, byHabit, deductions, ruleVersion: MOCK_RULE_VERSION, isKeyDay }
}

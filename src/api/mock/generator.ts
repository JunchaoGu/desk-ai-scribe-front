/**
 * 确定性 mock 数据集生成器（契约【四】）：种子伪随机（mulberry32），同一种子永远得到同一份数据。
 *
 * 数据特征（均为刻意构造）：
 * - 2026-01-01 ~ 2026-11-01（MOCK_END），约 8% 的日期未记录；
 *   今天（MOCK_END）刻意留空：验收"尚未保存 → 连续保存 1/2/3 次"的完整打卡流程；
 * - 周末得分偏低；2026-02-16 ~ 02-22 休假一周（isVacation 标记日志，答案全 null）；
 * - 约 10 天为补卡（source='makeup'）；部分日期 saveCount > 1；部分日期有复盘文本；
 * - 8 月起早睡明显改善；关键日：02-16 春节假期、06-15 恢复规律运动、08-03 早睡计划启动；
 * - 饮酒后次日运动分数偏低（概率 55% 不运动 / 25% 只做 5-20 分钟 / 20% 不受影响，非确定）；
 * - 08-01 前 formVersion=1，之后 =2；心情题只在 v2 记录。
 */
import dayjs from 'dayjs'
import {
  DATE_FORMAT,
  addDays,
  getWeekPeriod,
  getWeekStart,
  getWeekday,
  todayStr,
} from '@/lib/date'
import type {
  Answer,
  CheckinForm,
  DailyLog,
  DailyScore,
  Goal,
  GoalProgress,
  InsightItem,
  ReportDiagnosis,
  ReportRange,
  ReportStats,
  TodaySummary,
} from '../types'
import { FORM_V1, FORM_V2, QUESTION_IDS } from './forms'
import { MOCK_HABITS, MOCK_RULE_VERSION, scoreAnswers } from './scoring'

export const MOCK_YEAR = 2026
export const MOCK_START = '2026-01-01'
export const MOCK_END = '2026-11-01'
export const VACATION_START = '2026-02-16'
export const VACATION_END = '2026-02-22'
export const V2_FROM = '2026-08-01'

export const MOCK_KEY_DAYS = [
  { date: '2026-02-16', reason: '春节假期开始，暂停打卡一周' },
  { date: '2026-06-15', reason: '重新开始规律运动' },
  { date: '2026-08-03', reason: '早睡计划启动：连续一周 23:00 前入睡' },
] as const

/** 种子伪随机数生成器（mulberry32） */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface MockDataset {
  logs: Map<string, DailyLog>
  scores: Map<string, DailyScore>
  keyDays: Map<string, string>
}

/* ==================== 逐日草稿生成 ==================== */

interface DayDraft {
  sleep: string
  exercise: 'yes' | 'no'
  minutes: number | null
  alcohol: 'none' | 'light' | 'heavy'
  water: 'enough' | 'almost' | 'not_enough'
  study: 'none' | 'lt_1h' | '1_2h' | 'gt_2h'
  mood: 'good' | 'ok' | 'bad' | null
  reflection: string
}

function pick<T>(rng: () => number, options: readonly T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < options.length; i++) {
    r -= weights[i]!
    if (r <= 0) return options[i]!
  }
  return options[options.length - 1]!
}

function pickInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min
}

function genDraft(rng: () => number, date: string): DayDraft {
  const weekend = getWeekday(date) >= 6
  const improved = date >= V2_FROM

  const sleep = improved
    ? pick(rng, ['before_23', '23_24', '00_01', 'after_01'] as const, weekend ? [25, 45, 25, 5] : [60, 30, 8, 2])
    : pick(rng, ['before_23', '23_24', '00_01', 'after_01'] as const, weekend ? [10, 35, 40, 15] : [35, 40, 18, 7])

  const exercise = pick(rng, ['yes', 'no'] as const, weekend ? [65, 35] : [40, 60])
  const minutes = exercise === 'yes' ? (weekend ? pickInt(rng, 30, 75) : pickInt(rng, 20, 60)) : null

  const alcohol =
    rng() < (weekend ? 0.35 : 0.08)
      ? pick(rng, ['light', 'heavy'] as const, [7, 3])
      : 'none'

  const water = pick(
    rng,
    ['enough', 'almost', 'not_enough'] as const,
    weekend ? [35, 40, 25] : [50, 35, 15],
  )

  const study = weekend
    ? pick(rng, ['none', 'lt_1h', '1_2h', 'gt_2h'] as const, [70, 15, 10, 5])
    : pick(rng, ['none', 'lt_1h', '1_2h', 'gt_2h'] as const, [45, 20, 20, 15])

  const mood =
    date >= V2_FROM ? pick(rng, ['good', 'ok', 'bad'] as const, [50, 35, 15]) : null

  let reflection = ''
  if (alcohol !== 'none') {
    reflection = pick(
      rng,
      ['聚会喝了点酒，控制住了没有多喝。', '今天小聚，聊得很开心。', '没忍住又喝多了，明天注意。'],
      [4, 4, 2],
    )
  } else if (rng() < 0.2) {
    reflection = pick(rng, ['状态不错，继续保持。', '有点累，早点休息。', '工作很忙，运动挤时间做了。'], [4, 3, 3])
  }

  return { sleep, exercise, minutes, alcohol, water, study, mood, reflection }
}

function draftToAnswers(form: CheckinForm, draft: DayDraft): Record<string, Answer> {
  const has = (id: string): boolean =>
    form.sections.some((s) => s.questions.some((q) => q.id === id))
  const user = (value: Answer['value']): Answer => ({ value, origin: 'user' })

  const answers: Record<string, Answer> = {}
  if (has(QUESTION_IDS.sleep)) answers[QUESTION_IDS.sleep] = user(draft.sleep)
  if (has(QUESTION_IDS.exercise)) answers[QUESTION_IDS.exercise] = user(draft.exercise)
  if (draft.exercise === 'yes' && draft.minutes !== null && has(QUESTION_IDS.exMinutes)) {
    answers[QUESTION_IDS.exMinutes] = user(draft.minutes)
  }
  if (has(QUESTION_IDS.alcohol)) answers[QUESTION_IDS.alcohol] = user(draft.alcohol)
  if (draft.alcohol !== 'none' && has(QUESTION_IDS.alcoholDetail)) {
    answers[QUESTION_IDS.alcoholDetail] = user(
      draft.alcohol === 'heavy' ? '和朋友聚餐，喝多了。' : '和同事小酌一杯。',
    )
  }
  if (has(QUESTION_IDS.water)) answers[QUESTION_IDS.water] = user(draft.water)
  if (has(QUESTION_IDS.study)) answers[QUESTION_IDS.study] = user(draft.study)
  if (draft.mood !== null && has(QUESTION_IDS.mood)) answers[QUESTION_IDS.mood] = user(draft.mood)
  return answers
}

function emptyAnswers(form: CheckinForm): Record<string, Answer> {
  const answers: Record<string, Answer> = {}
  for (const section of form.sections) {
    for (const q of section.questions) answers[q.id] = { value: null, origin: 'default' }
  }
  return answers
}

/** 未记录日期的占位分数（total null ≠ 0 分） */
export function emptyScore(date: string): DailyScore {
  const byHabit: Record<string, number | null> = {}
  for (const h of MOCK_HABITS) byHabit[h.id] = null
  return { date, total: null, byHabit, deductions: [], ruleVersion: MOCK_RULE_VERSION, isKeyDay: false }
}

/* ==================== 主生成入口 ==================== */

export function createMockDataset(seed: number): MockDataset {
  const rng = mulberry32(seed)
  const logs = new Map<string, DailyLog>()
  const scores = new Map<string, DailyScore>()
  const keyDays = new Map<string, string>(MOCK_KEY_DAYS.map((k) => [k.date, k.reason]))

  // 1) 逐日生成草稿：约 8% 未记录；休假周照常占位（落库时覆盖为 null）
  const drafts = new Map<string, DayDraft>()
  const recorded = new Set<string>()
  for (let d = MOCK_START; d <= MOCK_END; d = addDays(d, 1)) {
    const vacation = d >= VACATION_START && d <= VACATION_END
    // 今天（MOCK_END）刻意不生成记录：总分环先显示"—"，首次保存 saveCount=1
    if (d !== MOCK_END && (vacation || rng() >= 0.08)) {
      recorded.add(d)
      drafts.set(d, genDraft(rng, d))
    }
  }

  // 2) 补卡日：从已记录的非休假日中随机抽 10 天
  const candidates = [...recorded].filter((d) => d < VACATION_START || d > VACATION_END)
  const backfill = new Set<string>()
  while (backfill.size < 10) {
    backfill.add(candidates[Math.floor(rng() * candidates.length)]!)
  }

  // 3) 饮酒 → 次日运动的滞后效应（概率化：55% 不运动 / 25% 只做 5-20 分钟 / 20% 不受影响）
  for (let d = MOCK_START; d < MOCK_END; d = addDays(d, 1)) {
    const draft = drafts.get(d)
    if (!draft || draft.alcohol === 'none') continue
    const next = drafts.get(addDays(d, 1))
    if (!next || next.exercise !== 'yes') continue
    const roll = rng()
    if (roll < 0.55) {
      next.exercise = 'no'
      next.minutes = null
    } else if (roll < 0.8) {
      next.minutes = pickInt(rng, 5, 20)
    }
  }

  // 4) 落库：答案按表单版本生成（v1 无心情题），saveCount 部分日期 > 1
  for (let d = MOCK_START; d <= MOCK_END; d = addDays(d, 1)) {
    const vacation = d >= VACATION_START && d <= VACATION_END
    const draft = drafts.get(d)
    if (!recorded.has(d)) {
      scores.set(d, emptyScore(d))
      continue
    }

    const form = d >= V2_FROM ? FORM_V2 : FORM_V1
    const answers = vacation ? emptyAnswers(form) : draftToAnswers(form, draft!)
    const reflection = vacation || !draft ? '' : draft.reflection
    const saveCount = vacation ? 1 : pick(rng, [1, 2, 3], [75, 18, 7])
    const lastSavedAt = `${d}T${String(pickInt(rng, 20, 23)).padStart(2, '0')}:${String(
      pickInt(rng, 0, 59),
    ).padStart(2, '0')}:00+08:00`

    const log: DailyLog = {
      date: d,
      formVersion: form.version,
      answers,
      reflection,
      source: backfill.has(d) ? 'makeup' : 'checkin',
      isVacation: vacation,
      saveCount,
      lastSavedAt,
    }
    logs.set(d, log)
    scores.set(d, scoreAnswers(form, answers, d, keyDays.has(d)))
  }

  return { logs, scores, keyDays }
}

/* ==================== 统计计算（供报告/概览/目标） ==================== */

function mean(values: number[]): number | null {
  if (values.length === 0) return null
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
}

/** 两个 'YYYY-MM-DD' 日期中较早的一个（字符串可直接字典序比较） */
function earlier(a: string, b: string): string {
  return a < b ? a : b
}

function stddev(values: number[]): number {
  if (values.length < 2) return 0
  const avg = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - avg) ** 2, 0) / (values.length - 1))
}

function periodMean(ds: MockDataset, habitId: string, start: string, end: string): number | null {
  const values: number[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const v = ds.scores.get(d)?.byHabit[habitId]
    if (v !== null && v !== undefined) values.push(v)
  }
  return mean(values)
}

function periodTotalMean(ds: MockDataset, start: string, end: string): number | null {
  const values: number[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const t = ds.scores.get(d)?.total
    if (t !== null && t !== undefined) values.push(t)
  }
  return mean(values)
}

function hasRecordedAnswers(log: DailyLog | undefined): boolean {
  return log !== undefined && !log.isVacation && Object.values(log.answers).some((a) => a.value !== null)
}

export function computeReportStats(
  ds: MockDataset,
  range: ReportRange,
  today: string = todayStr(),
): ReportStats {
  const last7Days = [...Array(7)].map((_, i) => {
    const date = addDays(today, -(6 - i))
    const score = ds.scores.get(date)
    return { date, total: score?.total ?? null, byHabit: score?.byHabit ?? {} }
  })

  const last4Weeks = [...Array(4)].map((_, i) => {
    const anchor = addDays(today, -i * 7)
    const start = getWeekStart(anchor)
    return { week: getWeekPeriod(anchor), avg: periodTotalMean(ds, start, addDays(start, 6)) }
  })

  const windowDays = range === '7d' ? 7 : range === '4w' ? 28 : range === '1m' ? 30 : 84
  const positiveIds = MOCK_HABITS.filter((h) => h.enabled && h.direction === 'positive').map((h) => h.id)
  const monthDaily = [...Array(windowDays)].map((_, i) => {
    const date = addDays(today, -(windowDays - 1 - i))
    const score = ds.scores.get(date)
    const byHabit: Record<string, number | null> = {}
    for (const h of MOCK_HABITS) byHabit[h.id] = score?.byHabit[h.id] ?? null
    const posVals = positiveIds
      .map((id) => byHabit[id])
      .filter((v): v is number => v !== null && v !== undefined)
    const total = score?.total ?? null
    return {
      date,
      score: total,
      positivity: mean(posVals),
      gap: total === null ? null : Math.round((100 - total) * 10) / 10,
      byHabit,
    }
  })

  // 雷达：本周 vs 上月
  const weekStart = getWeekStart(today)
  const weekEnd = addDays(weekStart, 6)
  const [prevMonthStart, prevMonthEnd] = monthRange(today, -1)
  const radar = MOCK_HABITS.filter((h) => h.enabled).map((h) => ({
    dimension: h.name,
    current: periodMean(ds, h.id, weekStart, weekEnd),
    previous: periodMean(ds, h.id, prevMonthStart, prevMonthEnd),
  }))

  // 预测：近 30 天均值 + 波动（EWMA 基线，上下界随天数放宽；source 固定 'estimate'）
  const recent: number[] = []
  for (let i = 29; i >= 0; i--) {
    const t = ds.scores.get(addDays(today, -i))?.total
    if (t !== null && t !== undefined) recent.push(t)
  }
  const forecast: ReportStats['forecast'] = []
  let forecastNote: string | undefined
  if (recent.length >= 5) {
    const last = recent[recent.length - 1]!
    const recentMean = mean(recent) ?? last
    const base = Math.max(0, Math.min(100, Math.round(last * 0.7 + recentMean * 0.3)))
    const sigma = Math.max(5, Math.round(stddev(recent)))
    for (let i = 1; i <= 7; i++) {
      const margin = Math.round((sigma / 2) * Math.sqrt(i))
      forecast.push({
        date: addDays(today, i),
        mean: base,
        lower: Math.max(0, base - margin),
        upper: Math.min(100, base + margin),
        source: 'estimate',
      })
    }
    if (base < recentMean - 5) {
      forecastNote = `未来一周预估均分约 ${base}，低于近 30 天均值 ${Math.round(recentMean)}，状态可能回落，注意睡眠与运动。`
    } else if (base > recentMean + 5) {
      forecastNote = `未来一周预估均分约 ${base}，高于近 30 天均值 ${Math.round(recentMean)}，保持当前节奏有望继续上行。`
    } else {
      forecastNote = `未来一周预估均分约 ${base}，与近 30 天水平接近，波动区间约 ±${Math.round(sigma / 2)}。`
    }
  }

  const diagnosis = computeDiagnosis(ds, today)
  const insights = [
    ...diagnosis.strengths,
    ...diagnosis.risks,
    ...diagnosis.opportunities,
  ]

  return {
    last7Days,
    last4Weeks,
    monthDaily,
    radar,
    forecast,
    forecastNote,
    insights,
    diagnosis,
  }
}

function monthRange(date: string, offset: number): [string, string] {
  const d = dayjs(date).add(offset, 'month')
  return [d.startOf('month').format(DATE_FORMAT), d.endOf('month').format(DATE_FORMAT)]
}

function computeDiagnosis(ds: MockDataset, today: string): ReportDiagnosis {
  const strengths: InsightItem[] = []
  const risks: InsightItem[] = []
  const opportunities: InsightItem[] = []

  // 1) 早睡改善
  const sleepPre = periodMean(ds, 'sleep', MOCK_START, addDays(V2_FROM, -1))
  const sleepPost = periodMean(ds, 'sleep', V2_FROM, earlier(MOCK_END, today))
  if (sleepPre !== null && sleepPost !== null) {
    const diff = Math.round(sleepPost - sleepPre)
    let n = 0
    for (let d = MOCK_START; d <= earlier(MOCK_END, today); d = addDays(d, 1)) {
      const v = ds.scores.get(d)?.byHabit['sleep']
      if (v !== null && v !== undefined) n += 1
    }
    const item: InsightItem = {
      text:
        diff > 0
          ? `早睡计划启动后，早睡维度平均分从 ${sleepPre} 提升到 ${sleepPost}（+${diff} 分），改善明显`
          : `早睡维度平均分由 ${sleepPre} 变为 ${sleepPost}（${diff} 分），暂未看到改善`,
      n,
      reliability: 'moderate',
    }
    if (diff > 0) strengths.push(item)
    else opportunities.push(item)
  }

  // 2) 饮酒 → 次日运动
  const pairs: number[] = []
  for (const log of ds.logs.values()) {
    const alcohol = log.answers[QUESTION_IDS.alcohol]?.value
    if (alcohol !== 'light' && alcohol !== 'heavy') continue
    const nextExercise = ds.scores.get(addDays(log.date, 1))?.byHabit['exercise']
    if (nextExercise !== null && nextExercise !== undefined) pairs.push(nextExercise)
  }
  if (pairs.length >= 3) {
    const passed = pairs.filter((s) => s >= 60).length
    const rate = Math.round((passed / pairs.length) * 100)
    risks.push({
      text: `前一晚饮酒的 ${pairs.length} 天里，次日运动完成率仅 ${rate}%`,
      n: pairs.length,
      reliability: 'preliminary',
    })
  }

  // 3) 周末 vs 工作日
  const weekendTotals: number[] = []
  const weekdayTotals: number[] = []
  for (let d = MOCK_START; d <= earlier(MOCK_END, today); d = addDays(d, 1)) {
    const t = ds.scores.get(d)?.total
    if (t === null || t === undefined) continue
    ;(getWeekday(d) >= 6 ? weekendTotals : weekdayTotals).push(t)
  }
  const weekendMean = mean(weekendTotals)
  const weekdayMean = mean(weekdayTotals)
  if (weekendMean !== null && weekdayMean !== null && weekdayMean > weekendMean) {
    risks.push({
      text: `周末平均 ${weekendMean} 分，比工作日平均 ${weekdayMean} 分低 ${Math.round(weekdayMean - weekendMean)} 分`,
      n: weekendTotals.length + weekdayTotals.length,
      reliability: 'moderate',
    })
  }

  // 4) 学习维度近 30 天
  const studyRecent = periodMean(ds, 'study', addDays(today, -29), today)
  const studyPrev = periodMean(ds, 'study', addDays(today, -59), addDays(today, -30))
  if (studyRecent !== null && studyPrev !== null) {
    const diff = Math.round(studyRecent - studyPrev)
    const item: InsightItem = {
      text:
        diff >= 0
          ? `近 30 天学习维度均分 ${studyRecent}，较上一段提升 ${diff} 分`
          : `近 30 天学习维度均分 ${studyRecent}，较上一段回落 ${Math.abs(diff)} 分`,
      n: 30,
      reliability: 'moderate',
    }
    if (diff >= 0) strengths.push(item)
    else opportunities.push(item)
  }

  // 5) 关键日
  const overall = periodTotalMean(ds, MOCK_START, earlier(MOCK_END, today))
  for (const keyDay of MOCK_KEY_DAYS) {
    const score = ds.scores.get(keyDay.date)?.total
    if (score === null || score === undefined) continue
    const compare =
      overall === null
        ? '与整体水平接近'
        : score > overall + 5
          ? `高于整体平均 ${overall} 分`
          : score < overall - 5
            ? `低于整体平均 ${overall} 分`
            : '与整体水平接近'
    opportunities.push({
      text: `关键日「${keyDay.reason}」当天得分 ${score}，${compare}`,
      n: 1,
      reliability: 'preliminary',
    })
  }

  const summaryParts: string[] = []
  if (strengths.length > 0) summaryParts.push(`已识别 ${strengths.length} 项优势`)
  if (risks.length > 0) summaryParts.push(`${risks.length} 项风险需警惕`)
  if (opportunities.length > 0) summaryParts.push(`${opportunities.length} 个可改进机会`)
  const summary =
    summaryParts.length > 0
      ? `综合诊断：${summaryParts.join('，')}。重点先稳住风险项，再放大已经跑通的优势习惯。`
      : '综合诊断：样本尚少，继续打卡后会生成更清晰的优势与风险判断。'

  return { summary, strengths, risks, opportunities }
}

export function computeTodaySummary(
  ds: MockDataset,
  today: string = todayStr(),
): TodaySummary {
  const todayScore = ds.scores.get(today)?.total ?? null

  // 连续记录：今天未记录则从昨天起算
  let cursor = hasRecordedAnswers(ds.logs.get(today)) ? today : addDays(today, -1)
  let streak = 0
  while (hasRecordedAnswers(ds.logs.get(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }

  const yearStart = `${dayjs(today).year()}-01-01`
  let yearCheckedDays = 0
  let bestStreak = 0
  let run = 0
  for (let d = yearStart; d <= today; d = addDays(d, 1)) {
    if (hasRecordedAnswers(ds.logs.get(d))) {
      yearCheckedDays += 1
      run += 1
      if (run > bestStreak) bestStreak = run
    } else {
      run = 0
    }
  }
  // 当前 streak 可能跨年：bestStreak 至少不低于当前 streak
  if (streak > bestStreak) bestStreak = streak

  const start30 = addDays(today, -29)
  const weekPeriod = getWeekPeriod(today)
  let last30Done = 0
  let vacationIn30 = 0
  const weekTotals: number[] = []
  for (let d = start30; d <= today; d = addDays(d, 1)) {
    const log = ds.logs.get(d)
    if (log?.isVacation) vacationIn30 += 1
    if (hasRecordedAnswers(log)) last30Done += 1
    if (getWeekPeriod(d) === weekPeriod) {
      const t = ds.scores.get(d)?.total
      if (t !== null && t !== undefined) weekTotals.push(t)
    }
  }
  const eligible = 30 - vacationIn30
  const completeness = eligible > 0 ? Math.round((last30Done / eligible) * 100) / 100 : 0

  return {
    streak,
    bestStreak,
    yearCheckedDays,
    last30Done,
    weekAvg: mean(weekTotals),
    completeness,
    todayScore,
  }
}

/* ==================== 目标进度 ==================== */

function goalPeriod(period: Goal['period'], today: string): [string, string] {
  if (period === 'week') {
    const start = getWeekStart(today)
    return [start, addDays(start, 6)]
  }
  if (period === 'month') {
    const d = dayjs(today)
    return [d.startOf('month').format(DATE_FORMAT), d.endOf('month').format(DATE_FORMAT)]
  }
  return [`${dayjs(today).year()}-01-01`, `${dayjs(today).year()}-12-31`]
}

/** 上一完整周期起止（相对 today 所在周期） */
function prevGoalPeriod(period: Goal['period'], today: string): [string, string] {
  if (period === 'week') {
    const start = addDays(getWeekStart(today), -7)
    return [start, addDays(start, 6)]
  }
  if (period === 'month') {
    const d = dayjs(today).subtract(1, 'month')
    return [d.startOf('month').format(DATE_FORMAT), d.endOf('month').format(DATE_FORMAT)]
  }
  const y = dayjs(today).year() - 1
  return [`${y}-01-01`, `${y}-12-31`]
}

function habitDays(
  ds: MockDataset,
  habitId: string,
  start: string,
  end: string,
): { date: string; value: number | null }[] {
  const out: { date: string; value: number | null }[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) {
    out.push({ date: d, value: ds.scores.get(d)?.byHabit[habitId] ?? null })
  }
  return out
}

function exerciseMinutes(ds: MockDataset, start: string, end: string): number {
  let sum = 0
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const log = ds.logs.get(d)
    if (log?.answers[QUESTION_IDS.exercise]?.value !== 'yes') continue
    const minutes = log.answers[QUESTION_IDS.exMinutes]?.value
    sum += typeof minutes === 'number' ? minutes : 30
  }
  return sum
}

const STUDY_MINUTES: Record<string, number> = { lt_1h: 30, '1_2h': 90, gt_2h: 150 }

function studyMinutes(ds: MockDataset, start: string, end: string): number {
  let sum = 0
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const value = ds.logs.get(d)?.answers[QUESTION_IDS.study]?.value
    if (typeof value === 'string') sum += STUDY_MINUTES[value] ?? 0
  }
  return sum
}

function computeMetric(ds: MockDataset, goal: Goal, start: string, end: string): number {
  const habitId = goal.habitId ?? ''
  const days = habitDays(ds, habitId, start, end)
  const values = days.map((d) => d.value).filter((v): v is number => v !== null)

  switch (goal.metric) {
    case 'count':
      return values.filter((v) => v >= 60).length
    case 'limit':
      return values.filter((v) => v < 100).length
    case 'avg':
      return mean(values) ?? 0
    case 'streak': {
      let n = 0
      for (let i = days.length - 1; i >= 0; i--) {
        const value = days[i]!.value
        if (value !== null && value >= 60) n += 1
        else break
      }
      return n
    }
    case 'sum': {
      if (habitId === 'exercise') return exerciseMinutes(ds, start, end)
      if (habitId === 'study') return studyMinutes(ds, start, end)
      return 0
    }
  }
}

function goalStatus(
  goal: Goal,
  current: number,
  target: number,
  expected: number,
  periodEnded: boolean,
): GoalProgress['status'] {
  let status: GoalProgress['status']
  if (goal.op === 'gte') {
    if (current >= target) status = 'achieved'
    else if (expected <= 0) status = 'ontrack'
    else {
      const ratio = current / expected
      status = ratio >= 1 ? 'ahead' : ratio >= 0.85 ? 'ontrack' : 'behind'
    }
  } else {
    if (current <= target) status = 'achieved'
    else if (expected <= 0) status = 'ontrack'
    else {
      const ratio = current / expected
      status = ratio <= 1 ? 'ahead' : ratio <= 1.2 ? 'ontrack' : 'behind'
    }
  }
  return periodEnded && status !== 'achieved' ? 'failed' : status
}

export function computeGoalProgress(
  ds: MockDataset,
  goal: Goal,
  today: string = todayStr(),
): GoalProgress {
  const [periodStart, periodEnd] = goalPeriod(goal.period, today)
  const totalDays = dayjs(periodEnd).diff(dayjs(periodStart), 'day') + 1
  const daysLeft = Math.max(0, dayjs(periodEnd).diff(dayjs(today), 'day'))
  const elapsed = Math.max(1, totalDays - daysLeft)
  const expected = Math.round(goal.target * (elapsed / totalDays) * 10) / 10
  const current = computeMetric(ds, goal, periodStart, earlier(periodEnd, today))
  const [prevStart, prevEnd] = prevGoalPeriod(goal.period, today)
  const prevCurrent = computeMetric(ds, goal, prevStart, prevEnd)
  const progress: GoalProgress = {
    goalId: goal.id,
    current,
    target: goal.target,
    expected,
    status: goalStatus(goal, current, goal.target, expected, periodEnd < today),
    periodStart,
    periodEnd,
    daysLeft,
    prevCurrent,
  }
  // 年目标：按自然月给出 12 个月月度进度（服务端计算，前端只渲染）
  if (goal.period === 'year') {
    const monthTarget = Math.round((goal.target / 12) * 10) / 10
    progress.monthly = []
    for (let m = 0; m < 12; m++) {
      const monthStart = dayjs(periodStart).add(m, 'month')
      const start = monthStart.format(DATE_FORMAT)
      const monthEnd = monthStart.endOf('month').format(DATE_FORMAT)
      progress.monthly.push({
        period: start.slice(0, 7),
        current: computeMetric(ds, goal, start, earlier(monthEnd, today)),
        target: monthTarget,
      })
    }
  }
  return progress
}

export function createInitialGoals(): Goal[] {
  return [
    {
      id: 'g-year-exercise',
      title: '今年运动至少 150 次',
      period: 'year',
      habitId: 'exercise',
      metric: 'count',
      op: 'gte',
      target: 150,
      source: 'manual',
    },
    {
      id: 'g-month-study',
      title: '本月累计学习 20 小时',
      period: 'month',
      habitId: 'study',
      metric: 'sum',
      op: 'gte',
      target: 1200,
      source: 'experiment',
    },
    {
      id: 'g-week-exercise',
      title: '每周运动至少 4 次',
      period: 'week',
      habitId: 'exercise',
      metric: 'count',
      op: 'gte',
      target: 4,
      source: 'manual',
    },
    {
      id: 'g-week-alcohol',
      title: '每周饮酒不超过 1 次',
      period: 'week',
      habitId: 'alcohol',
      metric: 'limit',
      op: 'lte',
      target: 1,
      source: 'manual',
    },
  ]
}

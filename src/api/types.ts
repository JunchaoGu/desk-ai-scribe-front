/**
 * 全部数据结构定义（与后端契约完全一致，契约【一】）。
 *
 * 全局约定：
 * - 日期一律为 'YYYY-MM-DD' 字符串，禁止用 new Date(字符串) 做业务判断，统一用 dayjs（见 src/lib/date.ts），一周从周一开始。
 * - 【未记录(null)】≠【0 分】：Answer.value 为 null 表示当天该题未记录，不参与任何均值，界面必须有独立视觉样式。
 * - 题型选项只携带语义（tone），分数一律由后端/mock 评分规则计算，前端组件绝不自行推导官方分数。
 */

/* ==================== 习惯定义 ==================== */

/** 习惯定义（展示用元数据，评分不在这里发生） */
export type HabitDef = {
  id: string
  name: string
  /** lucide 图标名，如 'moon'；未知图标名由组件回退默认图标 */
  icon: string
  direction: 'positive' | 'negative'
  weight: number
  enabled: boolean
  targetLabel?: string
}

/* ==================== 动态问卷（由后端下发） ==================== */

export type QuestionKind = 'single_choice' | 'multi_choice' | 'number' | 'text'

export type QuestionOption = {
  value: string
  label: string
  emoji?: string
  /** 只有语义，没有分数（评分由规则引擎按答案 value 计算） */
  tone?: 'good' | 'neutral' | 'warn'
}

export type QuestionBase = {
  /** 题目 id：稳定且不可复用（删除后不复用） */
  id: string
  prompt: string
  hint?: string
  icon?: string
  /** 关联的评分习惯；缺省 = "仅记录，不计分" */
  habitId?: string
  /** 父题答案 value 在 in 列表中时才显示本题 */
  showIf?: { questionId: string; in: string[] }
  archived?: boolean
}

export type SingleChoiceQuestion = QuestionBase & {
  kind: 'single_choice'
  options: QuestionOption[]
  defaultValue?: string
}

export type MultiChoiceQuestion = QuestionBase & {
  kind: 'multi_choice'
  options: QuestionOption[]
  defaultValue?: string[]
}

export type NumberQuestion = QuestionBase & {
  kind: 'number'
  unit?: string
  min?: number
  max?: number
  step?: number
  placeholder?: string
}

export type TextQuestion = QuestionBase & {
  kind: 'text'
  placeholder?: string
  maxLength?: number
}

/** 校验失败或未知题型的降级形态：保留 id/prompt，UI 可提示"暂不支持该题型" */
export type UnsupportedQuestion = QuestionBase & { kind: 'unsupported'; rawKind?: string }

export type Question =
  | SingleChoiceQuestion
  | MultiChoiceQuestion
  | NumberQuestion
  | TextQuestion
  | UnsupportedQuestion

export type FormSection = {
  id: string
  title: string
  description?: string
  questions: Question[]
}

export type ReflectionConfig = {
  enabled: boolean
  label: string
  placeholder?: string
  maxLength: number
}

export type CheckinForm = {
  version: number
  updatedAt: string
  updatedBy: 'user' | 'coach' | 'system'
  sections: FormSection[]
  reflection: ReflectionConfig
}

/* ==================== 打卡数据 ==================== */

export type AnswerValue = string | string[] | number

export type Answer = {
  /** null = 未记录（不等于 0 分） */
  value: AnswerValue | null
  origin: 'user' | 'default'
}

export type CheckinSubmission = {
  formVersion: number
  answers: Record<string, Answer>
  reflection: string
  source: 'checkin' | 'makeup'
}

export type DailyLog = {
  date: string
  formVersion: number
  answers: Record<string, Answer>
  reflection: string
  source: 'checkin' | 'makeup'
  isVacation: boolean
  saveCount: number
  lastSavedAt: string
}

export type DailyScore = {
  date: string
  /** null = 当天未记录（休假/漏记），不是 0 分 */
  total: number | null
  byHabit: Record<string, number | null>
  deductions: { habitId: string; points: number; reason: string }[]
  ruleVersion: number
  isKeyDay: boolean
}

export type SaveResult = {
  score: DailyScore
  feedback?: string
  savedAt: string
  saveCount: number
}

/* ==================== 教练改题提案 ==================== */

export type FormOp =
  | { op: 'add_question'; sectionId: string; index?: number; question: Question }
  | { op: 'update_question'; questionId: string; patch: Partial<Question> }
  | { op: 'archive_question'; questionId: string }
  | { op: 'reorder'; sectionId: string; questionIds: string[] }
  | { op: 'update_reflection'; patch: Partial<ReflectionConfig> }

export type FormChangeProposal = {
  id: string
  summary: string
  reason: string
  diffLines: { type: 'add' | 'modify' | 'archive' | 'reorder'; text: string }[]
  ops: FormOp[]
  effectiveFrom: 'today' | 'tomorrow'
  status: 'pending' | 'applied' | 'rejected' | 'reverted' | 'expired'
  resultingVersion?: number
}

export type FormVersionInfo = {
  version: number
  updatedAt: string
  updatedBy: 'user' | 'coach' | 'system'
  summary: string
}

/* ==================== 目标 ==================== */

export type GoalMetric = 'count' | 'sum' | 'avg' | 'streak' | 'limit'

export type Goal = {
  id: string
  title: string
  period: 'week' | 'month' | 'year'
  habitId?: string
  metric: GoalMetric
  op: 'gte' | 'lte'
  target: number
  source: 'manual' | 'experiment'
}

export type GoalProgress = {
  goalId: string
  current: number
  target: number
  expected: number
  status: 'achieved' | 'ahead' | 'ontrack' | 'behind' | 'failed'
  periodStart: string
  periodEnd: string
  daysLeft: number
  /**
   * 年目标的 12 个月月度进度（period 为 YYYY-MM，current/target 由服务端计算）。
   * 仅年目标返回；前端只渲染，不得自行推算。
   */
  monthly?: { period: string; current: number; target: number }[]
  /** 上一周期同目标的 current（服务端计算，供趋势对比）；无法计算时缺省 */
  prevCurrent?: number
}

/* ==================== 今日规划（便签） ==================== */

/** 一天一张便签；同一天重复保存 = 覆盖（幂等） */
export type DailyPlan = {
  /** 归属日期 'YYYY-MM-DD' */
  date: string
  /** 便签自由内容（随手记） */
  note: string
  /** 最后保存时间（由服务端写入） */
  updatedAt: string
}

/* ==================== 对话 ==================== */

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant' | 'tool'
  content: string
  createdAt: string
  tool?: { name: string; summary: string }
  memoryRefs?: { id: string; label: string }[]
  proposal?: FormChangeProposal
}

/** streamChat 事件：完整消息（开始/结束）或增量文本 */
export type ChatStreamEvent =
  | { message: ChatMessage }
  | { delta: string; messageId: string }

/* ==================== 报告统计 ==================== */

export type Reliability = 'preliminary' | 'moderate' | 'high'

export type ReportRange = '7d' | '4w' | '1m' | '12w'

export type InsightItem = {
  text: string
  n: number
  reliability: Reliability
}

/** AI 诊断：总起小结 + 优势 / 风险 / 机会分类（均由服务端生成） */
export type ReportDiagnosis = {
  summary: string
  strengths: InsightItem[]
  risks: InsightItem[]
  opportunities: InsightItem[]
}

export type ReportStats = {
  /** 近 7 天：每日总分与各维度分（未记录为 null） */
  last7Days: { date: string; total: number | null; byHabit: Record<string, number | null> }[]
  /** 近 4 周：每周均分（该周全部未记录为 null） */
  last4Weeks: { week: string; avg: number | null }[]
  /**
   * 按 range 窗口的每日序列（7d/4w/1m/12w → 7/28/30/84 天）。
   * score=总分；positivity=正向习惯均值；gap=距满分缺口；byHabit=各维度。
   */
  monthDaily: {
    date: string
    score: number | null
    positivity: number | null
    gap: number | null
    byHabit: Record<string, number | null>
  }[]
  /** 维度雷达：本周 vs 上月（0-100 均值，无数据为 null） */
  radar: { dimension: string; current: number | null; previous: number | null }[]
  /** 未来 7 天预测（source 固定 'estimate'，标注为估算、非官方） */
  forecast: { date: string; mean: number; lower: number; upper: number; source: 'estimate' }[]
  /** 预测风险提示（服务端根据近期走势生成；无风险时缺省） */
  forecastNote?: string
  /** 洞察列表（扁平，兼容旧入口）；完整分类见 diagnosis */
  insights: InsightItem[]
  /** AI 诊断总览 */
  diagnosis: ReportDiagnosis
}

/* ==================== 今日概览 ==================== */

/** getTodaySummary 返回值：官方指标一律由后端/mock 计算，前端只渲染 */
export type TodaySummary = {
  /** 当前连续打卡天数（今天未记录则从昨天起算） */
  streak: number
  /** 历史最长连续打卡天数 */
  bestStreak: number
  /** 今年累计已打卡天数（非休假且有作答） */
  yearCheckedDays: number
  /** 近 30 天完成打卡天数 */
  last30Done: number
  /** 本周均分；本周全部未记录为 null */
  weekAvg: number | null
  /** 近 30 天记录完整度 0–1（剔除休假日） */
  completeness: number
  /** 今日总分；尚未保存为 null */
  todayScore: number | null
}

/* ==================== API 接口 ==================== */

export interface LifelogApi {
  getHabits(): Promise<HabitDef[]>
  getWall(year: number): Promise<{ logs: DailyLog[]; scores: DailyScore[] }>
  /** 有记录的日期返回当时的表单快照；无记录返回当前表单；超出补卡范围 mode='readonly' */
  getCheckinForm(
    date: string,
  ): Promise<{ form: CheckinForm; log: DailyLog | null; mode: 'today' | 'makeup' | 'readonly' }>
  /** 同一天重复提交 = 覆盖（幂等），saveCount +1 */
  saveCheckin(date: string, submission: CheckinSubmission): Promise<SaveResult>
  getDay(date: string): Promise<{
    log: DailyLog | null
    score: DailyScore | null
    feedback?: string
    form: CheckinForm | null
  }>
  getTodaySummary(): Promise<TodaySummary>
  setVacation(date: string, on: boolean): Promise<void>
  getGoals(period: Goal['period']): Promise<{ goal: Goal; progress: GoalProgress }[]>
  saveGoal(goal: Goal): Promise<Goal>
  deleteGoal(id: string): Promise<void>
  /** 某天的便签；尚未写过返回 null */
  getPlan(date: string): Promise<DailyPlan | null>
  /** 保存/覆盖某天的便签（幂等），updatedAt 由服务端写入 */
  savePlan(plan: DailyPlan): Promise<DailyPlan>
  /** 全部已保存便签，按日期倒序（含今天，页面自行区分） */
  getPlanHistory(): Promise<DailyPlan[]>
  getReportStats(range: ReportRange): Promise<ReportStats>
  /** 事件流：先 assistant 起始消息 → 增量 delta → tool 消息 → 继续 delta → 同 id 的完整 assistant 消息 */
  streamChat(
    sessionDate: string,
    text: string,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent>
  /** 应用提案：表单 version+1、updatedBy='coach' */
  applyFormChange(proposalId: string): Promise<{ form: CheckinForm; proposal: FormChangeProposal }>
  rejectFormChange(proposalId: string): Promise<FormChangeProposal>
  /** 撤销已应用提案：回到上一个版本内容（version 再 +1） */
  revertFormChange(proposalId: string): Promise<{ form: CheckinForm; proposal: FormChangeProposal }>
  getFormHistory(): Promise<FormVersionInfo[]>
  getDataStatus(): Promise<{ state: 'ok' | 'retrying' | 'file_locked'; message?: string }>
}

export type ApiMode = 'mock' | 'http'

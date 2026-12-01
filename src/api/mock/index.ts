/**
 * Mock 实现：内存数据集 + 动态表单版本栈 + 改题提案生命周期（契约【四】）。
 *
 * - 所有方法带 150-400ms 随机延迟（测试可用 configureMockDelay 关闭）；
 * - saveCheckin 真正更新内存数据：同一天重复提交 = 覆盖（幂等），saveCount +1，
 *   并额外约 300ms 后附带一句 feedback；
 * - 补卡限最近 7 天（含今天），超出返回 readonly（getCheckinForm）/ 报错（saveCheckin）；
 * - streamChat：按字符间隔吐出回复，包含一次 tool 消息与 memoryRefs；
 *   用户消息同时含"题"与（加/增加/删/去掉/改）时，返回带 proposal 的助手消息；
 * - applyFormChange：版本 +1、updatedBy='coach'；revertFormChange：回到上一个版本内容；
 * - 所有返回值经 src/api/schema.ts 同一套 zod 校验（mock 吃狗粮）；
 * - 开发开关（localStorage）：
 *   mock_file_locked='1' → getDataStatus 返回 file_locked
 *   mock_save_fail='1'    → saveCheckin 约 50% 概率模拟随机失败
 * - 今日规划便签由用户亲手填写，mock 模式下也持久化到 localStorage（见 ./plans.ts）。
 */
import dayjs from 'dayjs'
import { ApiError } from '../errors'
import { parseCheckinForm, parseFormChangeProposal, parseSaveResult } from '../schema'
import type {
  Answer,
  ChatStreamEvent,
  CheckinForm,
  CheckinSubmission,
  DailyLog,
  DailyPlan,
  DailyScore,
  FormChangeProposal,
  FormVersionInfo,
  Goal,
  GoalProgress,
  HabitDef,
  LifelogApi,
  ReportRange,
  ReportStats,
  SaveResult,
  TodaySummary,
} from '../types'
import { addDays, todayStr } from '@/lib/date'
import { isMakeupAllowed, MAKEUP_WINDOW_DAYS } from '@/lib/checkinWindow'
import {
  MOCK_YEAR,
  createMockDataset,
  computeGoalProgress,
  computeReportStats,
  computeTodaySummary,
  createInitialGoals,
  emptyScore,
} from './generator'
import type { MockDataset } from './generator'
import { MOCK_HABITS, scoreAnswers } from './scoring'
import {
  FORM_V2,
  INITIAL_FORM_HISTORY,
  MEDITATION_QUESTION,
  applyOps,
  cloneForm,
  createFormSnapshots,
} from './forms'
import * as planStore from './plans'

const SEED = 20261101

/* ---------- 模块级内存状态：同一页面会话内修改会保留；刷新后按种子重建 ---------- */

const dataset: MockDataset = createMockDataset(SEED)
const formSnapshots = createFormSnapshots()
let currentForm: CheckinForm = cloneForm(FORM_V2)
const formHistory: FormVersionInfo[] = [...INITIAL_FORM_HISTORY]
const proposals: FormChangeProposal[] = []
let goals: Goal[] = createInitialGoals()
let proposalSeq = 0
let messageSeq = 0

/** 网络延迟区间（毫秒） */
let delayRange: [number, number] = [150, 400]

/** 测试/开发用：关闭或调整模拟延迟 */
export function configureMockDelay(range: [number, number]): void {
  delayRange = range
}

async function networkDelay(): Promise<void> {
  const [min, max] = delayRange
  if (max <= 0) return
  await new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)))
}

/** 流式输出的字符间隔（延迟关闭时同样关闭） */
async function charDelay(): Promise<void> {
  if (delayRange[1] <= 0) return
  await new Promise((resolve) => setTimeout(resolve, 20))
}

function nowIso(): string {
  return dayjs().format('YYYY-MM-DDTHH:mm:ss+08:00')
}

/** mock 输出也过一遍 zod（吃狗粮） */
function checkedForm(form: CheckinForm): CheckinForm {
  return parseCheckinForm(form)
}

function cloneLog(log: DailyLog): DailyLog {
  return { ...log, answers: { ...log.answers } }
}

function cloneScore(score: DailyScore): DailyScore {
  return {
    ...score,
    byHabit: { ...score.byHabit },
    deductions: score.deductions.map((d) => ({ ...d })),
  }
}

function findProposal(id: string): FormChangeProposal {
  const proposal = proposals.find((p) => p.id === id)
  if (!proposal) throw new ApiError(`提案 ${id} 不存在`)
  return proposal
}

/** 开发开关：mock_save_fail='1' 时约 50% 概率模拟保存失败 */
function maybeSaveFail(): void {
  if (
    typeof localStorage !== 'undefined' &&
    localStorage.getItem('mock_save_fail') === '1' &&
    Math.random() < 0.5
  ) {
    throw new ApiError('保存失败：开发开关 mock_save_fail 已开启，本次为模拟随机失败')
  }
}

/* ---------- 反馈与对话模板 ---------- */

function feedbackFor(score: DailyScore): string {
  if (score.total === null) return '今天没有记录内容，记得补上哦。'
  if (score.total >= 90) return '今天表现很棒，所有维度都接近满分。'
  if (score.deductions.length > 0) {
    const top = score.deductions.reduce((a, b) => (b.points > a.points ? b : a))
    return `今天扣分主要在「${top.reason}」，明天从这一项开始改善。`
  }
  return '中规中矩的一天，继续保持。'
}

interface Reply {
  text: string
  toolName: string
  toolSummary: string
  memoryRefs: { id: string; label: string }[]
  proposal?: FormChangeProposal
}

/** 用户消息同时含"题"与（加/增加/删/去掉/改）→ 产出改题提案 */
function detectProposal(text: string): FormChangeProposal | undefined {
  if (!text.includes('题')) return undefined
  if (!/加|增加|删|去掉|改/.test(text)) return undefined
  proposalSeq += 1
  const raw: FormChangeProposal = {
    id: `proposal-${proposalSeq}`,
    summary: '新增「今天冥想了吗？是/否」仅记录题',
    reason: '你提到想调整打卡题，先加一道冥想记录题观察效果，不影响评分',
    diffLines: [{ type: 'add', text: '+ 新增「今天冥想了吗？」（是/否，仅记录）' }],
    ops: [
      { op: 'add_question', sectionId: 'sec-main', question: structuredClone(MEDITATION_QUESTION) },
    ],
    effectiveFrom: 'tomorrow',
    status: 'pending',
  }
  return parseFormChangeProposal(raw) // 吃狗粮
}

function buildReply(text: string): Reply {
  const stats = computeReportStats(dataset, '7d')
  const sleepInsight = stats.insights.find((i) => i.text.includes('早睡'))
  const alcoholInsight = stats.insights.find((i) => i.text.includes('饮酒'))

  const proposal = detectProposal(text)
  if (proposal) {
    proposals.push(proposal)
    return {
      text: `好的，我拟了一个改题提案：${proposal.summary}。原因是：${proposal.reason}。你可以确认应用、否决或稍后再看。`,
      toolName: 'getCheckinForm',
      toolSummary: '读取当前打卡问卷结构',
      memoryRefs: [{ id: 'mem-form-v2', label: '问卷 v2（含心情题）' }],
      proposal,
    }
  }
  if (/早睡|睡眠|作息|睡/.test(text)) {
    return {
      text: `${sleepInsight?.text ?? '早睡情况近期没有明显变化'}。建议继续坚持睡前 1 小时不刷手机的实验，周复盘时对比数据再下结论。`,
      toolName: 'getReportStats',
      toolSummary: '拉取近期得分统计',
      memoryRefs: [
        { id: 'mem-sleep', label: '早睡习惯改善' },
        { id: 'mem-keyday', label: '早睡计划启动（2026-08-03）' },
      ],
    }
  }
  if (/酒|运动|锻炼|健身/.test(text)) {
    return {
      text: `${alcoholInsight?.text ?? '饮酒与运动的关系暂时没有足够数据'}。建议聚会尽量安排在运动日之后，或次日把运动目标降到 10 分钟，保住完成率。`,
      toolName: 'getWall',
      toolSummary: '读取年度打卡墙数据',
      memoryRefs: [{ id: 'mem-alcohol', label: '饮酒与运动的关系' }],
    }
  }
  return {
    text: '我看了你最近 30 天的记录，整体完成度不错。需要我分析某个具体习惯，或者给出下周的实验建议吗？',
    toolName: 'getTodaySummary',
    toolSummary: '计算今日概览',
    memoryRefs: [{ id: 'mem-sleep', label: '早睡习惯改善' }],
  }
}

/* ---------- Mock 实现 ---------- */

export class MockLifelogApi implements LifelogApi {
  async getHabits(): Promise<HabitDef[]> {
    await networkDelay()
    return MOCK_HABITS.map((h) => ({ ...h }))
  }

  async getWall(year: number): Promise<{ logs: DailyLog[]; scores: DailyScore[] }> {
    await networkDelay()
    if (year !== MOCK_YEAR) return { logs: [], scores: [] }
    const logs = [...dataset.logs.values()]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((l) => cloneLog(l))
    const scores: DailyScore[] = []
    for (let d = `${year}-01-01`; d <= `${year}-12-31`; d = addDays(d, 1)) {
      const score = dataset.scores.get(d)
      scores.push(score ? cloneScore(score) : emptyScore(d))
    }
    return { logs, scores }
  }

  async getCheckinForm(
    date: string,
  ): Promise<{ form: CheckinForm; log: DailyLog | null; mode: 'today' | 'makeup' | 'readonly' }> {
    await networkDelay()
    const today = todayStr()
    if (date > today) {
      return { form: checkedForm(cloneForm(currentForm)), log: null, mode: 'readonly' }
    }
    const log = dataset.logs.get(date)
    // 有记录 → 当时的表单快照；无记录 → 当前表单
    const snapshot = log ? (formSnapshots.get(log.formVersion) ?? currentForm) : currentForm
    const mode: 'today' | 'makeup' | 'readonly' =
      date === today ? 'today' : isMakeupAllowed(date, today) ? 'makeup' : 'readonly'
    return { form: checkedForm(cloneForm(snapshot)), log: log ? cloneLog(log) : null, mode }
  }

  async saveCheckin(date: string, submission: CheckinSubmission): Promise<SaveResult> {
    await networkDelay()
    maybeSaveFail()
    const today = todayStr()
    if (date > today) throw new ApiError('不能提前为未来日期打卡')
    if (!isMakeupAllowed(date, today)) {
      throw new ApiError(`补卡仅限最近 ${MAKEUP_WINDOW_DAYS} 天（含今天），${date} 超出范围`)
    }

    const form = currentForm
    // 规范化：表单每题都落一个 Answer（未作答 → default 缺省值或 null）
    const normalized: Record<string, Answer> = {}
    for (const section of form.sections) {
      for (const q of section.questions) {
        const given = submission.answers[q.id]
        if (given) {
          normalized[q.id] = { value: given.value, origin: given.origin }
        } else if (q.kind === 'single_choice' && q.defaultValue !== undefined) {
          normalized[q.id] = { value: q.defaultValue, origin: 'default' }
        } else {
          normalized[q.id] = { value: null, origin: 'default' }
        }
      }
    }

    const existing = dataset.logs.get(date)
    const saveCount = (existing?.saveCount ?? 0) + 1
    const lastSavedAt = nowIso()
    const log: DailyLog = {
      date,
      formVersion: form.version,
      answers: normalized,
      reflection: submission.reflection,
      source: date === today ? 'checkin' : submission.source,
      isVacation: existing?.isVacation ?? false,
      saveCount,
      lastSavedAt,
    }
    const score = scoreAnswers(form, normalized, date, dataset.keyDays.has(date))
    dataset.logs.set(date, log)
    dataset.scores.set(date, score)

    // 模拟评分引擎耗时约 300ms，随后附带 feedback（测试关闭延迟时跳过）
    if (delayRange[1] > 0) {
      await new Promise((resolve) => setTimeout(resolve, 300))
    }

    const result: SaveResult = {
      score,
      feedback: feedbackFor(score),
      savedAt: lastSavedAt,
      saveCount,
    }
    return parseSaveResult(result)
  }

  async getDay(date: string): Promise<{
    log: DailyLog | null
    score: DailyScore | null
    feedback?: string
    form: CheckinForm | null
  }> {
    await networkDelay()
    const log = dataset.logs.get(date)
    if (!log) return { log: null, score: null, form: null }
    const score = dataset.scores.get(date) ?? null
    const form = formSnapshots.get(log.formVersion) ?? null
    return {
      log: cloneLog(log),
      score: score ? cloneScore(score) : null,
      feedback: score ? feedbackFor(score) : undefined,
      form: form ? checkedForm(cloneForm(form)) : null,
    }
  }

  async getTodaySummary(): Promise<TodaySummary> {
    await networkDelay()
    return computeTodaySummary(dataset)
  }

  async setVacation(date: string, on: boolean): Promise<void> {
    await networkDelay()
    const today = todayStr()
    if (date > today) throw new ApiError('未来日期不能标记休假')
    const existing = dataset.logs.get(date)
    if (on) {
      if (existing) existing.isVacation = true
      else {
        const log: DailyLog = {
          date,
          formVersion: currentForm.version,
          answers: {},
          reflection: '',
          source: 'checkin',
          isVacation: true,
          saveCount: 1,
          lastSavedAt: nowIso(),
        }
        dataset.logs.set(date, log)
      }
      dataset.scores.set(date, emptyScore(date))
    } else if (existing?.isVacation) {
      const hasAnswers = Object.values(existing.answers).some((a) => a.value !== null)
      if (hasAnswers) {
        existing.isVacation = false
        const form = formSnapshots.get(existing.formVersion) ?? currentForm
        dataset.scores.set(
          date,
          scoreAnswers(form, existing.answers, date, dataset.keyDays.has(date)),
        )
      } else {
        dataset.logs.delete(date)
        dataset.scores.set(date, emptyScore(date))
      }
    }
  }

  async getGoals(period: Goal['period']): Promise<{ goal: Goal; progress: GoalProgress }[]> {
    await networkDelay()
    return goals
      .filter((g) => g.period === period)
      .map((goal) => ({ goal: { ...goal }, progress: computeGoalProgress(dataset, goal) }))
  }

  async saveGoal(goal: Goal): Promise<Goal> {
    await networkDelay()
    const index = goals.findIndex((g) => g.id === goal.id)
    if (index >= 0) goals[index] = { ...goal }
    else goals.push({ ...goal })
    return { ...goal }
  }

  async deleteGoal(id: string): Promise<void> {
    await networkDelay()
    goals = goals.filter((g) => g.id !== id)
  }

  async getPlan(date: string): Promise<DailyPlan | null> {
    await networkDelay()
    return planStore.getPlan(date)
  }

  async savePlan(plan: DailyPlan): Promise<DailyPlan> {
    await networkDelay()
    return planStore.savePlan(plan)
  }

  async getPlanHistory(): Promise<DailyPlan[]> {
    await networkDelay()
    return planStore.getPlanHistory()
  }

  async getReportStats(range: ReportRange): Promise<ReportStats> {
    await networkDelay()
    return computeReportStats(dataset, range)
  }

  async *streamChat(
    _sessionDate: string,
    text: string,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    await networkDelay()
    const reply = buildReply(text)
    const mid = Math.floor(reply.text.length / 2)
    messageSeq += 1
    const assistantId = `msg-${messageSeq}`
    const createdAt = nowIso()

    // 起始消息：占位内容为空，随后 delta 逐字填充
    yield {
      message: {
        id: assistantId,
        role: 'assistant',
        content: '',
        createdAt,
        memoryRefs: reply.memoryRefs,
        proposal: reply.proposal,
      },
    }
    for (const ch of reply.text.slice(0, mid)) {
      if (signal?.aborted) return
      yield { delta: ch, messageId: assistantId }
      await charDelay()
    }

    // 一次 tool 消息
    messageSeq += 1
    yield {
      message: {
        id: `msg-${messageSeq}`,
        role: 'tool',
        content: '',
        createdAt: nowIso(),
        tool: { name: reply.toolName, summary: reply.toolSummary },
      },
    }
    for (const ch of reply.text.slice(mid)) {
      if (signal?.aborted) return
      yield { delta: ch, messageId: assistantId }
      await charDelay()
    }

    // 结束消息：同 id 的完整 assistant 消息（替换占位）
    yield {
      message: {
        id: assistantId,
        role: 'assistant',
        content: reply.text,
        createdAt,
        memoryRefs: reply.memoryRefs,
        proposal: reply.proposal,
      },
    }
  }

  async applyFormChange(
    proposalId: string,
  ): Promise<{ form: CheckinForm; proposal: FormChangeProposal }> {
    await networkDelay()
    const proposal = findProposal(proposalId)
    if (proposal.status !== 'pending') {
      throw new ApiError(`提案状态为「${proposal.status}」，无法应用`)
    }
    const next = applyOps(currentForm, proposal.ops)
    const version = currentForm.version + 1
    next.version = version
    next.updatedAt = nowIso()
    next.updatedBy = 'coach'
    const checked = checkedForm(next)
    currentForm = checked
    formSnapshots.set(version, cloneForm(checked))
    formHistory.push({ version, updatedAt: checked.updatedAt, updatedBy: 'coach', summary: proposal.summary })
    proposal.status = 'applied'
    proposal.resultingVersion = version
    return { form: cloneForm(checked), proposal: { ...proposal } }
  }

  async rejectFormChange(proposalId: string): Promise<FormChangeProposal> {
    await networkDelay()
    const proposal = findProposal(proposalId)
    if (proposal.status !== 'pending') {
      throw new ApiError(`提案状态为「${proposal.status}」，无法否决`)
    }
    proposal.status = 'rejected'
    return { ...proposal }
  }

  async revertFormChange(
    proposalId: string,
  ): Promise<{ form: CheckinForm; proposal: FormChangeProposal }> {
    await networkDelay()
    const proposal = findProposal(proposalId)
    if (proposal.status !== 'applied' || proposal.resultingVersion === undefined) {
      throw new ApiError('只有已应用的提案才能撤销')
    }
    if (proposal.resultingVersion !== currentForm.version) {
      throw new ApiError('该提案不是当前表单版本的最近变更，无法撤销')
    }
    const previous = formSnapshots.get(proposal.resultingVersion - 1)
    if (!previous) throw new ApiError('找不到上一个表单版本，无法撤销')

    const restored = cloneForm(previous)
    const version = currentForm.version + 1
    restored.version = version
    restored.updatedAt = nowIso()
    restored.updatedBy = 'coach'
    const checked = checkedForm(restored)
    currentForm = checked
    formSnapshots.set(version, cloneForm(checked))
    formHistory.push({
      version,
      updatedAt: checked.updatedAt,
      updatedBy: 'coach',
      summary: `撤销提案：${proposal.summary}`,
    })
    proposal.status = 'reverted'
    return { form: cloneForm(checked), proposal: { ...proposal } }
  }

  async getFormHistory(): Promise<FormVersionInfo[]> {
    await networkDelay()
    return formHistory.map((h) => ({ ...h }))
  }

  async getDataStatus(): Promise<{ state: 'ok' | 'retrying' | 'file_locked'; message?: string }> {
    await networkDelay()
    const locked =
      typeof localStorage !== 'undefined' && localStorage.getItem('mock_file_locked') === '1'
    return locked
      ? { state: 'file_locked', message: '数据文件被占用（模拟），请先关闭文件后重试' }
      : { state: 'ok', message: '数据正常' }
  }
}

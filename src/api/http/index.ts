/**
 * HTTP 实现：当前阶段打通「打卡墙 + 保存 + 单日查看 + 今日汇总」。
 *
 * 后端的事实来源是 MySQL；评分、表单定义、目标、洞察、教练等能力尚未接入，
 * 这些方法暂时委托给 MockLifelogApi，保证其余页面继续可用。
 *
 * 对齐范围：
 * - getWall / getDay / saveCheckin / getTodaySummary / getCheckinForm(日志部分) → HTTP
 * - getHabits / goals / plans / report / chat / proposals → mock 兜底
 *
 * 返回数据仍按契约走与 mock 相同的类型；saveCheckin 额外经过 parseSaveResult 校验。
 */
import { isMakeupAllowed } from '@/lib/checkinWindow'
import { todayStr } from '@/lib/date'
import { ApiError } from '../errors'
import { MockLifelogApi, configureMockDelay } from '../mock'
import { FORM_V1, FORM_V2, cloneForm } from '../mock/forms'
import { parseSaveResult } from '../schema'
import type {
  Answer,
  CheckinForm,
  CheckinSubmission,
  ChatStreamEvent,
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

const DEFAULT_BASE = 'http://127.0.0.1:8000'

interface BackendRecord {
  date: string
  formVersion: number
  answers: Record<string, Answer>
  reflection: string
  source: 'checkin' | 'makeup'
  isVacation: boolean
  saveCount: number
  lastSavedAt: string
}

interface BackendSummary {
  totalDays: number
  totalSaves: number
  firstDate: string | null
  lastDate: string | null
  currentStreak: number
  bestStreak: number
  yearCheckedDays: number
  last30Days: number
}

interface BackendListResponse {
  records: BackendRecord[]
  summary: BackendSummary
}

interface BackendDayResponse {
  log: BackendRecord | null
}

interface BackendSaveResponse {
  status: 'accepted'
  message: string
  date: string
  saveCount: number
  savedTo: ('excel' | 'mysql')[]
  receivedAt: string
}

function toDailyLog(record: BackendRecord): DailyLog {
  return {
    date: record.date,
    formVersion: record.formVersion,
    answers: record.answers,
    reflection: record.reflection,
    source: record.source,
    isVacation: record.isVacation,
    saveCount: record.saveCount,
    lastSavedAt: record.lastSavedAt,
  }
}

/** 后端只保存 formVersion，不保存表单定义；v1/v2 用 mock 快照兜底。 */
function formForVersion(version: number): CheckinForm | null {
  if (version === FORM_V1.version) return cloneForm(FORM_V1)
  if (version === FORM_V2.version) return cloneForm(FORM_V2)
  return null
}

function blankScore(date: string, ruleVersion: number): DailyScore {
  return {
    date,
    total: null,
    byHabit: {},
    deductions: [],
    ruleVersion,
    isKeyDay: false,
  }
}

export class HttpLifelogApi implements LifelogApi {
  private readonly baseUrl: string
  private readonly mock = new MockLifelogApi()

  constructor(baseUrl?: string) {
    this.baseUrl = (baseUrl || import.meta.env.VITE_API_BASE || DEFAULT_BASE).replace(/\/+$/, '')
    // 兜底 mock 不再模拟网络延迟，避免表单打开被无谓拖慢。
    configureMockDelay([0, 0])
  }

  // ------------------------------------------------------ 已对齐：打卡墙 / 单日 / 保存

  async getWall(year: number): Promise<{ logs: DailyLog[]; scores: DailyScore[] }> {
    const data = await this.request<BackendListResponse>(`/api/checkins?year=${year}`)
    return {
      logs: data.records.map(toDailyLog),
      // 评分尚未接入后端；打卡墙按「记录项数」着色。
      scores: [],
    }
  }

  async getDay(date: string): Promise<{
    log: DailyLog | null
    score: DailyScore | null
    feedback?: string
    form: CheckinForm | null
  }> {
    const log = await this.fetchLog(date)
    if (!log) return { log: null, score: null, form: null }

    // 后端暂无表单快照，用 mock 的 v1/v2 快照兜底；仍不满足时用当前表单。
    const form = formForVersion(log.formVersion) ?? (await this.mock.getCheckinForm(date)).form
    return { log, score: null, form }
  }

  async getCheckinForm(date: string): Promise<{
    form: CheckinForm
    log: DailyLog | null
    mode: 'today' | 'makeup' | 'readonly'
  }> {
    const [base, log] = await Promise.all([
      this.mock.getCheckinForm(date),
      this.fetchLog(date),
    ])
    const today = todayStr()
    const mode: 'today' | 'makeup' | 'readonly' =
      date > today
        ? 'readonly'
        : date === today
          ? 'today'
          : isMakeupAllowed(date, today)
            ? 'makeup'
            : 'readonly'

    return {
      form: (log && formForVersion(log.formVersion)) ?? base.form,
      log,
      mode,
    }
  }

  async saveCheckin(date: string, submission: CheckinSubmission): Promise<SaveResult> {
    const data = await this.request<BackendSaveResponse>(`/api/checkins/${date}`, {
      method: 'POST',
      body: JSON.stringify(submission),
    })
    return parseSaveResult({
      // 评分未接入：返回 null 分占位，界面显示「—」而不是伪造分数。
      score: blankScore(date, submission.formVersion),
      savedAt: data.receivedAt,
      saveCount: data.saveCount,
    })
  }

  async getTodaySummary(): Promise<TodaySummary> {
    const data = await this.request<BackendListResponse>('/api/checkins')
    const summary = data.summary
    return {
      streak: summary.currentStreak,
      bestStreak: summary.bestStreak,
      yearCheckedDays: summary.yearCheckedDays,
      last30Done: summary.last30Days,
      // 评分未接入：均分、今日总分保持 null。
      weekAvg: null,
      completeness: Math.min(1, summary.last30Days / 30),
      todayScore: null,
    }
  }

  async setVacation(_date: string, _on: boolean): Promise<void> {
    throw new ApiError('休假功能尚未接入后端，当前版本暂不支持保存休假标记')
  }

  async getDataStatus(): Promise<{ state: 'ok' | 'retrying' | 'file_locked'; message?: string }> {
    try {
      await this.request<{ status: string }>('/health')
      return { state: 'ok' }
    } catch {
      return { state: 'retrying', message: '无法连接后端' }
    }
  }

  // ------------------------------------------------------ 尚未接入后端：mock 兜底

  async getHabits(): Promise<HabitDef[]> {
    return this.mock.getHabits()
  }

  async getGoals(period: Goal['period']): Promise<{ goal: Goal; progress: GoalProgress }[]> {
    return this.mock.getGoals(period)
  }

  async saveGoal(goal: Goal): Promise<Goal> {
    return this.mock.saveGoal(goal)
  }

  async deleteGoal(id: string): Promise<void> {
    return this.mock.deleteGoal(id)
  }

  async getPlan(date: string): Promise<DailyPlan | null> {
    return this.mock.getPlan(date)
  }

  async savePlan(plan: DailyPlan): Promise<DailyPlan> {
    return this.mock.savePlan(plan)
  }

  async getPlanHistory(): Promise<DailyPlan[]> {
    return this.mock.getPlanHistory()
  }

  async getReportStats(range: ReportRange): Promise<ReportStats> {
    return this.mock.getReportStats(range)
  }

  async *streamChat(
    sessionDate: string,
    text: string,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    yield* this.mock.streamChat(sessionDate, text, signal)
  }

  async applyFormChange(
    proposalId: string,
  ): Promise<{ form: CheckinForm; proposal: FormChangeProposal }> {
    return this.mock.applyFormChange(proposalId)
  }

  async rejectFormChange(proposalId: string): Promise<FormChangeProposal> {
    return this.mock.rejectFormChange(proposalId)
  }

  async revertFormChange(
    proposalId: string,
  ): Promise<{ form: CheckinForm; proposal: FormChangeProposal }> {
    return this.mock.revertFormChange(proposalId)
  }

  async getFormHistory(): Promise<FormVersionInfo[]> {
    return this.mock.getFormHistory()
  }

  // ------------------------------------------------------ internals

  private async fetchLog(date: string): Promise<DailyLog | null> {
    const data = await this.request<BackendDayResponse>(`/api/checkins/${date}`)
    return data.log ? toDailyLog(data.log) : null
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}${path}`
    const headers = new Headers(init?.headers)
    headers.set('Content-Type', 'application/json')

    let response: Response
    try {
      response = await fetch(url, { ...init, headers })
    } catch {
      throw new ApiError(`无法连接后端 ${this.baseUrl}，请确认服务已启动`)
    }

    if (!response.ok) throw await this.toApiError(response)
    return (await response.json()) as T
  }

  private async toApiError(response: Response): Promise<ApiError> {
    let message = `请求失败（HTTP ${response.status}）`
    try {
      const body = (await response.json()) as { detail?: unknown }
      const detail = body.detail
      if (typeof detail === 'string') {
        message = detail
      } else if (Array.isArray(detail)) {
        const parts = detail.map((item) => {
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as { msg: unknown }).msg)
          }
          return ''
        })
        if (parts.some(Boolean)) message = parts.filter(Boolean).join('；')
      } else if (detail && typeof detail === 'object') {
        const d = detail as { code?: unknown; message?: unknown }
        if (typeof d.message === 'string') {
          message = typeof d.code === 'string' ? `${d.message}（${d.code}）` : d.message
        }
      }
    } catch {
      // 非 JSON 错误响应：保留通用文案
    }
    return new ApiError(message, response.status)
  }
}

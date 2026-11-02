/**
 * HTTP 实现：对接后端（联调时在本文件实现真实请求）。
 *
 * 当前为空壳：所有方法抛出"未实现"（契约【三】）。
 * 联调时注意：返回值必须与 mock 一样经过 src/api/schema.ts 的同一套 zod 校验。
 */
import { ApiError } from '../errors'
import type {
  CheckinForm,
  CheckinSubmission,
  ChatStreamEvent,
  DailyLog,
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

function notImplemented(): never {
  throw new ApiError('未实现：HTTP 后端尚未接入，当前请使用 VITE_API_MODE=mock（联调时在 src/api/http/index.ts 实现）')
}

export class HttpLifelogApi implements LifelogApi {
  async getHabits(): Promise<HabitDef[]> {
    return notImplemented()
  }

  async getWall(_year: number): Promise<{ logs: DailyLog[]; scores: DailyScore[] }> {
    return notImplemented()
  }

  async getCheckinForm(
    _date: string,
  ): Promise<{ form: CheckinForm; log: DailyLog | null; mode: 'today' | 'makeup' | 'readonly' }> {
    return notImplemented()
  }

  async saveCheckin(_date: string, _submission: CheckinSubmission): Promise<SaveResult> {
    return notImplemented()
  }

  async getDay(_date: string): Promise<{
    log: DailyLog | null
    score: DailyScore | null
    feedback?: string
    form: CheckinForm | null
  }> {
    return notImplemented()
  }

  async getTodaySummary(): Promise<TodaySummary> {
    return notImplemented()
  }

  async setVacation(_date: string, _on: boolean): Promise<void> {
    return notImplemented()
  }

  async getGoals(_period: Goal['period']): Promise<{ goal: Goal; progress: GoalProgress }[]> {
    return notImplemented()
  }

  async saveGoal(_goal: Goal): Promise<Goal> {
    return notImplemented()
  }

  async deleteGoal(_id: string): Promise<void> {
    return notImplemented()
  }

  async getReportStats(_range: ReportRange): Promise<ReportStats> {
    return notImplemented()
  }

  async *streamChat(
    _sessionDate: string,
    _text: string,
    _signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    notImplemented()
  }

  async applyFormChange(
    _proposalId: string,
  ): Promise<{ form: CheckinForm; proposal: FormChangeProposal }> {
    return notImplemented()
  }

  async rejectFormChange(_proposalId: string): Promise<FormChangeProposal> {
    return notImplemented()
  }

  async revertFormChange(
    _proposalId: string,
  ): Promise<{ form: CheckinForm; proposal: FormChangeProposal }> {
    return notImplemented()
  }

  async getFormHistory(): Promise<FormVersionInfo[]> {
    return notImplemented()
  }

  async getDataStatus(): Promise<{ state: 'ok' | 'retrying' | 'file_locked'; message?: string }> {
    return notImplemented()
  }
}

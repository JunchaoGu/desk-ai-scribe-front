import { beforeEach, describe, expect, it } from 'vitest'
import { MockLifelogApi, configureMockDelay } from '@/api/mock'
import { V2_FROM, createMockDataset } from '@/api/mock/generator'
import { MOCK_HABITS, scoreAnswers } from '@/api/mock/scoring'
import { FORM_V2, QUESTION_IDS } from '@/api/mock/forms'
import { ApiError } from '@/api'
import type { ChatStreamEvent, Goal } from '@/api'
import { addDays, todayStr } from '@/lib/date'

function hasQuestion(form: { sections: { questions: { id: string }[] }[] }, id: string): boolean {
  return form.sections.some((s) => s.questions.some((q) => q.id === id))
}

describe('Mock 数据与 API（契约版）', () => {
  beforeEach(() => {
    configureMockDelay([0, 0])
  })

  /* ---------- 1) 未记录(null) ≠ 0 分 ---------- */

  it('未记录(null) 与 0 分严格区分：0 分拉低总分，null 不参与；全部未记录 total 为 null', () => {
    const answered = {
      'q-sleep': { value: 'before_23', origin: 'user' as const },
      'q-exercise': { value: null, origin: 'default' as const }, // 未记录
      'q-water': { value: 'enough', origin: 'user' as const },
      'q-alcohol': { value: 'none', origin: 'user' as const },
      'q-study': { value: 'gt_2h', origin: 'user' as const },
    }
    const withNull = scoreAnswers(FORM_V2, answered, '2026-10-01')
    expect(withNull.byHabit['exercise']).toBeNull()
    expect(withNull.total).toBe(100) // 其余四维满分，未记录不参与

    const withZero = scoreAnswers(
      FORM_V2,
      { ...answered, 'q-exercise': { value: 'no', origin: 'user' as const } },
      '2026-10-01',
    )
    expect(withZero.byHabit['exercise']).toBe(0)
    expect(withZero.total).toBeLessThan(withNull.total!)
    expect(withZero.deductions.some((d) => d.habitId === 'exercise')).toBe(true)

    const allNull = scoreAnswers(FORM_V2, {}, '2026-10-01')
    expect(allNull.total).toBeNull() // 全部未记录 ≠ 0 分
  })

  /* ---------- 2) saveCheckin 幂等 + saveCount 递增 ---------- */

  it('saveCheckin 同一天重复提交为覆盖（幂等），saveCount 递增，打卡墙只有一条日志', async () => {
    const api = new MockLifelogApi()
    const date = todayStr()
    const first = await api.saveCheckin(date, {
      formVersion: 2,
      reflection: '',
      source: 'checkin',
      answers: {
        'q-exercise': { value: 'yes', origin: 'user' },
        'q-ex-minutes': { value: 60, origin: 'user' },
      },
    })
    const second = await api.saveCheckin(date, {
      formVersion: 2,
      reflection: '改了一下答案',
      source: 'checkin',
      answers: { 'q-exercise': { value: 'no', origin: 'user' } },
    })
    expect(second.saveCount).toBe(first.saveCount + 1)
    expect(second.feedback).toBeTruthy()

    const day = await api.getDay(date)
    expect(day.log?.answers['q-exercise']?.value).toBe('no')
    expect(day.log?.reflection).toBe('改了一下答案')
    expect(day.score?.total).toBe(second.score.total)

    const wall = await api.getWall(2026)
    expect(wall.logs.filter((l) => l.date === date)).toHaveLength(1)
    expect(wall.scores.find((s) => s.date === date)?.total).toBe(second.score.total)
  })

  /* ---------- 3) 种子确定性 ---------- */

  it('种子随机：同种子生成完全一致的数据，不同种子不同', () => {
    const totalsOf = (d: ReturnType<typeof createMockDataset>) =>
      [...d.scores.values()].map((s) => s.total)
    const a = createMockDataset(42)
    const b = createMockDataset(42)
    const c = createMockDataset(43)
    expect(totalsOf(a)).toEqual(totalsOf(b))
    expect(totalsOf(a)).not.toEqual(totalsOf(c))
  })

  /* ---------- 4) 历史日期返回当时的表单快照 ---------- */

  it('历史日期返回当时的表单快照而非当前表单：v1 无心情题，v2 有；无记录日期返回当前表单', async () => {
    const api = new MockLifelogApi()
    const wall = await api.getWall(2026)
    const v1Log = wall.logs.find((l) => l.date < V2_FROM)
    const v2Log = wall.logs.find((l) => l.date >= V2_FROM)
    expect(v1Log).toBeDefined()
    expect(v2Log).toBeDefined()

    const v1 = await api.getCheckinForm(v1Log!.date)
    expect(v1.form.version).toBe(1)
    expect(hasQuestion(v1.form, QUESTION_IDS.mood)).toBe(false)
    expect(v1.mode).toBe('readonly') // 远早于最近 7 天补卡窗口

    const v2 = await api.getCheckinForm(v2Log!.date)
    expect(v2.form.version).toBe(2)
    expect(hasQuestion(v2.form, QUESTION_IDS.mood)).toBe(true)

    // 无记录的日期 → 当前表单（初始为 v2）
    const missing = wall.scores.find(
      (s) => s.total === null && !wall.logs.some((l) => l.date === s.date),
    )
    expect(missing).toBeDefined()
    const result = await api.getCheckinForm(missing!.date)
    expect(result.log).toBeNull()
    expect(result.form.version).toBe(2)
  })

  /* ---------- 5) streamChat 事件流 ---------- */

  it('streamChat：起始消息 → 逐字 delta → tool 消息 → 同 id 完整消息，且含 memoryRefs', async () => {
    const api = new MockLifelogApi()
    const events: ChatStreamEvent[] = []
    for await (const ev of api.streamChat('2026-11-01', '我最近早睡怎么样')) events.push(ev)

    const messages = events.flatMap((e) => ('message' in e ? [e.message] : []))
    const deltas = events.flatMap((e) => ('delta' in e ? [e] : []))
    const assistant = messages.filter((m) => m.role === 'assistant')
    expect(assistant).toHaveLength(2)
    expect(assistant[0]!.content).toBe('')
    expect(assistant[0]!.id).toBe(assistant[1]!.id) // 结束消息按 id 替换占位
    expect(assistant[1]!.content).toBe(deltas.map((d) => d.delta).join(''))
    expect(assistant[1]!.memoryRefs!.length).toBeGreaterThan(0)
    expect(messages.some((m) => m.role === 'tool' && m.tool)).toBe(true)
  })

  /* ---------- 6) 改题提案生命周期 ---------- */

  it('含"题"与"加"的消息产出提案；apply 版本+1；revert 回到上一版本', async () => {
    const api = new MockLifelogApi()
    const events: ChatStreamEvent[] = []
    for await (const ev of api.streamChat('2026-11-01', '帮我加一道冥想题')) events.push(ev)

    const proposalMessage = events
      .flatMap((e) => ('message' in e ? [e.message] : []))
      .find((m) => m.proposal !== undefined)
    expect(proposalMessage?.proposal?.status).toBe('pending')
    expect(proposalMessage!.proposal!.ops[0]!.op).toBe('add_question')

    const historyBefore = await api.getFormHistory()
    const applied = await api.applyFormChange(proposalMessage!.proposal!.id)
    expect(applied.form.version).toBe(historyBefore.at(-1)!.version + 1)
    expect(applied.form.updatedBy).toBe('coach')
    expect(hasQuestion(applied.form, QUESTION_IDS.meditation)).toBe(true)
    expect(applied.proposal.status).toBe('applied')

    const historyAfter = await api.getFormHistory()
    expect(historyAfter.at(-1)!.version).toBe(applied.form.version)

    const reverted = await api.revertFormChange(proposalMessage!.proposal!.id)
    expect(reverted.form.version).toBe(applied.form.version + 1)
    expect(hasQuestion(reverted.form, QUESTION_IDS.meditation)).toBe(false)
    expect(reverted.proposal.status).toBe('reverted')
  })

  /* ---------- 7) 目标 CRUD ---------- */

  it('getGoals 按周期返回目标与进度；saveGoal 新增、deleteGoal 删除', async () => {
    const api = new MockLifelogApi()
    const week = await api.getGoals('week')
    expect(week.length).toBeGreaterThanOrEqual(1)
    for (const item of week) {
      expect(item.progress.goalId).toBe(item.goal.id)
      expect(['achieved', 'ahead', 'ontrack', 'behind', 'failed']).toContain(item.progress.status)
    }

    const goal: Goal = {
      id: 'g-test',
      title: '测试目标',
      period: 'week',
      habitId: 'exercise',
      metric: 'count',
      op: 'gte',
      target: 3,
      source: 'manual',
    }
    await api.saveGoal(goal)
    const after = await api.getGoals('week')
    expect(after.find((i) => i.goal.id === 'g-test')).toBeDefined()

    await api.deleteGoal('g-test')
    const gone = await api.getGoals('week')
    expect(gone.find((i) => i.goal.id === 'g-test')).toBeUndefined()
  })

  /* ---------- 8) 补卡窗口 ---------- */

  it('补卡限最近 7 天（含今天）：更早日期 saveCheckin 报错，getCheckinForm 返回 readonly', async () => {
    const api = new MockLifelogApi()
    const today = todayStr()
    const allowedEdge = addDays(today, -6)
    const allowed = await api.getCheckinForm(allowedEdge)
    expect(allowed.mode).toBe('makeup')

    const oldDate = addDays(today, -7)
    await expect(
      api.saveCheckin(oldDate, { formVersion: 2, reflection: '', source: 'makeup', answers: {} }),
    ).rejects.toThrow(ApiError)

    const result = await api.getCheckinForm(oldDate)
    expect(result.mode).toBe('readonly')

    const future = await api.getCheckinForm(addDays(today, 1))
    expect(future.mode).toBe('readonly')
  })

  /* ---------- 9) 概览/报告/状态冒烟 ---------- */

  it('getTodaySummary / getReportStats / getDataStatus / getHabits 返回合理数据', async () => {
    const api = new MockLifelogApi()
    const summary = await api.getTodaySummary()
    expect(summary.streak).toBeGreaterThanOrEqual(0)
    expect(summary.bestStreak).toBeGreaterThanOrEqual(summary.streak)
    expect(summary.yearCheckedDays).toBeGreaterThanOrEqual(0)
    expect(summary.last30Done).toBeGreaterThanOrEqual(0)
    expect(summary.completeness).toBeGreaterThanOrEqual(0)
    expect(summary.completeness).toBeLessThanOrEqual(1)

    const report = await api.getReportStats('4w')
    expect(report.last7Days).toHaveLength(7)
    expect(report.last4Weeks).toHaveLength(4)
    expect(report.monthDaily).toHaveLength(28)
    expect(report.monthDaily.every((d) => 'positivity' in d && 'gap' in d && 'byHabit' in d)).toBe(
      true,
    )
    expect(report.forecast.length).toBeGreaterThan(0)
    expect(report.forecast.every((f) => f.source === 'estimate')).toBe(true)
    expect(report.forecastNote).toBeTruthy()
    expect(report.radar).toHaveLength(MOCK_HABITS.filter((h) => h.enabled).length)
    expect(report.insights.length).toBeGreaterThan(0)
    expect(report.diagnosis.summary.length).toBeGreaterThan(0)
    expect(
      report.diagnosis.strengths.length +
        report.diagnosis.risks.length +
        report.diagnosis.opportunities.length,
    ).toBe(report.insights.length)

    const status = await api.getDataStatus()
    expect(status.state).toBe('ok')

    const habits = await api.getHabits()
    expect(habits).toHaveLength(MOCK_HABITS.length)
    expect(habits.every((h) => h.id && h.name && h.weight > 0)).toBe(true)
  })
})

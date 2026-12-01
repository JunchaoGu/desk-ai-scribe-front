import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpLifelogApi } from '@/api/http'
import { todayStr } from '@/lib/date'
import type { CheckinSubmission } from '@/api'

const RECORD = {
  date: '2026-11-30',
  formVersion: 2,
  answers: {
    'q-sleep': { value: 'before_23', origin: 'user' as const },
    'q-exercise': { value: 'yes', origin: 'user' as const },
    'q-study': { value: null, origin: 'default' as const },
  },
  reflection: '今天状态不错',
  source: 'checkin' as const,
  isVacation: false,
  saveCount: 2,
  lastSavedAt: '2026-11-30T12:00:00Z',
}

const SUMMARY = {
  totalDays: 3,
  totalSaves: 4,
  firstDate: '2026-11-27',
  lastDate: '2026-11-30',
  currentStreak: 2,
  bestStreak: 5,
  yearCheckedDays: 3,
  last30Days: 3,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('HttpLifelogApi：打卡墙 / 保存 / 单日 / 汇总', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('getWall 从后端 records 映射 logs，没有评分时 scores 为空', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ records: [RECORD], summary: SUMMARY }))
    const api = new HttpLifelogApi('http://backend.test')

    const wall = await api.getWall(2026)

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://backend.test/api/checkins?year=2026')
    expect(wall.logs).toHaveLength(1)
    expect(wall.logs[0]).toMatchObject({
      date: '2026-11-30',
      formVersion: 2,
      reflection: '今天状态不错',
      saveCount: 2,
    })
    expect(wall.scores).toEqual([])
  })

  it('getTodaySummary 映射后端全量汇总，评分字段保持 null', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ records: [], summary: SUMMARY }))
    const api = new HttpLifelogApi('http://backend.test')

    const summary = await api.getTodaySummary()

    expect(summary).toMatchObject({
      streak: 2,
      bestStreak: 5,
      yearCheckedDays: 3,
      last30Done: 3,
      weekAvg: null,
      todayScore: null,
    })
    expect(summary.completeness).toBeCloseTo(3 / 30)
  })

  it('getDay 返回数据库日志，表单按 formVersion 用 mock 快照兜底', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ log: RECORD }))
    const api = new HttpLifelogApi('http://backend.test')

    const day = await api.getDay('2026-11-30')

    expect(day.log?.reflection).toBe('今天状态不错')
    expect(day.score).toBeNull()
    expect(day.form?.version).toBe(2)
  })

  it('getCheckinForm 用数据库日志覆盖 mock 日志，并保留日期模式', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ log: RECORD }))
    const api = new HttpLifelogApi('http://backend.test')
    const today = todayStr()

    const result = await api.getCheckinForm(today)

    expect(result.log?.date).toBe('2026-11-30')
    expect(result.mode).toBe('today')
    expect(result.form.version).toBe(2)
  })

  it('saveCheckin 向后端 POST，并返回 null 分占位结果', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        status: 'accepted',
        message: '已保存至 Excel 与 MySQL',
        date: '2026-11-30',
        saveCount: 3,
        savedTo: ['excel', 'mysql'],
        receivedAt: '2026-11-30T13:00:00Z',
      }),
    )
    const api = new HttpLifelogApi('http://backend.test')
    const submission: CheckinSubmission = {
      formVersion: 2,
      answers: { 'q-sleep': { value: 'before_23', origin: 'user' } },
      reflection: '今天状态不错',
      source: 'checkin',
    }

    const result = await api.saveCheckin('2026-11-30', submission)

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('http://backend.test/api/checkins/2026-11-30')
    expect(init).toMatchObject({ method: 'POST' })
    expect(JSON.parse(init.body as string)).toEqual(submission)
    expect(result.saveCount).toBe(3)
    expect(result.savedAt).toBe('2026-11-30T13:00:00Z')
    expect(result.score.total).toBeNull()
    expect(result.score.date).toBe('2026-11-30')
  })

  it('后端结构化错误转为带错误码的 ApiError', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { detail: { code: 'FUTURE_DATE', message: '不能给未来日期打卡' } },
        422,
      ),
    )
    const api = new HttpLifelogApi('http://backend.test')

    await expect(api.getDay('2026-12-01')).rejects.toThrow(
      '不能给未来日期打卡（FUTURE_DATE）',
    )
  })
})

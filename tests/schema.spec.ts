import { describe, expect, it } from 'vitest'
import { parseCheckinForm, parseSaveResult } from '@/api/schema'
import { FORM_V1, FORM_V2 } from '@/api/mock/forms'

function baseForm(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 3,
    updatedAt: '2026-11-01T00:00:00+08:00',
    updatedBy: 'coach',
    sections: [
      {
        id: 'sec-main',
        title: '今日选择',
        questions: [
          { id: 'q-a', prompt: '普通题', kind: 'single_choice', options: [{ value: 'a', label: 'A' }] },
        ],
      },
    ],
    reflection: { enabled: true, label: '今日复盘', maxLength: 1000 },
    ...overrides,
  }
}

describe('schema 运行时校验（zod）', () => {
  it('未知题型降级为 unsupported：保留 id 与 prompt，不抛错', () => {
    const raw = baseForm({
      sections: [
        {
          id: 'sec-main',
          title: '今日选择',
          questions: [
            { id: 'q-slider', prompt: '滑杆题', kind: 'slider', min: 0, max: 10 },
            { id: 'q-a', prompt: '普通题', kind: 'single_choice', options: [{ value: 'a', label: 'A' }] },
          ],
        },
      ],
    })
    const form = parseCheckinForm(raw)
    const question = form.sections[0]!.questions.find((q) => q.id === 'q-slider')
    expect(question?.kind).toBe('unsupported')
    expect(question?.id).toBe('q-slider')
    expect(question?.prompt).toBe('滑杆题')
    if (!question || question.kind !== 'unsupported') throw new Error('应降级为 unsupported')
    expect(question.rawKind).toBe('slider')
  })

  it('单题校验失败同样降级（如 single_choice 缺 options），不拖垮整表', () => {
    const raw = baseForm({
      sections: [
        {
          id: 'sec-main',
          title: '今日选择',
          questions: [{ id: 'q-bad', prompt: '坏题', kind: 'single_choice' }],
        },
      ],
    })
    const form = parseCheckinForm(raw)
    const question = form.sections[0]!.questions[0]!
    expect(question.kind).toBe('unsupported')
    expect(question.id).toBe('q-bad')
    expect(question.prompt).toBe('坏题')
  })

  it('section/reflection 结构损坏 → 整表报错并给出可读信息', () => {
    expect(() => parseCheckinForm(baseForm({ sections: 'not-an-array' }))).toThrow(
      /\[schema\].*sections/,
    )
    expect(() => parseCheckinForm(baseForm({ sections: [] }))).toThrow(/\[schema\].*sections/)
    expect(() => parseCheckinForm(baseForm({ reflection: { enabled: true } }))).toThrow(
      /\[schema\].*reflection/,
    )
  })

  it('内置 v1/v2 表单快照能通过自身校验（mock 吃狗粮）', () => {
    expect(parseCheckinForm(FORM_V1).version).toBe(1)
    const v2 = parseCheckinForm(FORM_V2)
    expect(v2.version).toBe(2)
    expect(v2.sections[0]!.questions.some((q) => q.id === 'q-mood')).toBe(true)
  })

  it('SaveResult 校验：合法数据通过，缺 score 报错', () => {
    const good = {
      score: {
        date: '2026-11-01',
        total: 80,
        byHabit: { sleep: 100, exercise: null },
        deductions: [],
        ruleVersion: 1,
        isKeyDay: false,
      },
      feedback: '不错',
      savedAt: '2026-11-01T21:30:00+08:00',
      saveCount: 2,
    }
    expect(parseSaveResult(good).saveCount).toBe(2)
    expect(() => parseSaveResult({ feedback: 'x' })).toThrow(/\[schema\]/)
  })
})

/**
 * 打卡草稿逻辑单测（useCheckinDraft + 可见性/迁移/提交构造）。
 * node 环境没有 localStorage，用内存 stub 注入 globalThis。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import dayjs from 'dayjs'
import {
  AUTOSAVE_DEBOUNCE_MS,
  DRAFT_KEY_PREFIX,
  collectVisibleQuestions,
  isQuestionVisible,
  migrateAnswers,
  stableStringify,
  useCheckinDraft,
} from '@/composables/useCheckinDraft'
import { FORM_V2, QUESTION_IDS, applyOps, cloneForm } from '@/api/mock/forms'
import type { CheckinForm, DailyLog } from '@/api'

class MemoryStorage {
  private map = new Map<string, string>()

  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }

  clear(): void {
    this.map.clear()
  }
}

function storage(): MemoryStorage {
  return globalThis.localStorage as unknown as MemoryStorage
}

function makeLog(overrides: Partial<DailyLog> = {}): DailyLog {
  return {
    date: '2026-11-01',
    formVersion: 2,
    answers: {
      [QUESTION_IDS.sleep]: { value: 'after_01', origin: 'user' },
    },
    reflection: '已保存内容',
    source: 'checkin',
    isVacation: false,
    saveCount: 2,
    lastSavedAt: dayjs().subtract(1, 'hour').toISOString(),
    ...overrides,
  }
}

function draftForm(): CheckinForm {
  return cloneForm(FORM_V2)
}

function findQuestion(form: CheckinForm, id: string) {
  for (const section of form.sections) {
    const question = section.questions.find((q) => q.id === id)
    if (question) return question
  }
  return undefined
}

beforeEach(() => {
  vi.useRealTimers()
  ;(globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage()
})

describe('草稿状态与动态问卷逻辑', () => {
  it('stableStringify：对象键顺序无关（脏比较可靠）', () => {
    const a = stableStringify({ b: 1, a: { d: 2, c: 3 } })
    const b = stableStringify({ a: { c: 3, d: 2 }, b: 1 })
    expect(a).toBe(b)
  })

  it('无草稿、无日志：只预选带 defaultValue 的题目（origin=default），其余不预选', () => {
    const form = draftForm()
    const sleep = findQuestion(form, QUESTION_IDS.sleep)
    if (!sleep || sleep.kind !== 'single_choice') throw new Error('题目不存在')
    sleep.defaultValue = '23_24'

    const draft = useCheckinDraft()
    draft.load('2026-11-01', form, null)
    expect(draft.answers.value[QUESTION_IDS.sleep]).toEqual({
      value: '23_24',
      origin: 'default',
    })
    expect(draft.answers.value[QUESTION_IDS.exercise]).toBeUndefined()

    // 提交时 default 原样保留，不得悄悄改成 user
    const submission = draft.buildSubmission(form, 'checkin')
    expect(submission.answers[QUESTION_IDS.sleep]).toEqual({ value: '23_24', origin: 'default' })
    expect(submission.formVersion).toBe(form.version)
  })

  it('未回答的可见题提交为 { value: null, origin: user }；未记录≠未提交', () => {
    const draft = useCheckinDraft()
    const form = draftForm()
    draft.load('2026-11-01', form, null)
    const submission = draft.buildSubmission(form, 'checkin')
    expect(submission.answers[QUESTION_IDS.sleep]).toEqual({ value: null, origin: 'user' })
    expect(submission.reflection).toBe('')
    // 隐藏子题不进入提交（exercise 未回答 → 分钟题隐藏）
    expect(submission.answers[QUESTION_IDS.exMinutes]).toBeUndefined()
    expect(submission.source).toBe('checkin')
  })

  it('载入优先级：本地草稿晚于上次保存时草稿胜出；否则服务端记录胜出；无草稿时用日志', () => {
    const date = '2026-11-01'
    const log = makeLog()

    // 1) 草稿 updatedAt 晚于 log.lastSavedAt → 草稿
    storage().setItem(
      DRAFT_KEY_PREFIX + date,
      JSON.stringify({
        formVersion: 2,
        answers: { [QUESTION_IDS.sleep]: { value: 'before_23', origin: 'user' } },
        reflection: '草稿内容',
        updatedAt: dayjs().add(1, 'hour').toISOString(),
      }),
    )
    const draftA = useCheckinDraft()
    draftA.load(date, draftForm(), log)
    expect(draftA.answers.value[QUESTION_IDS.sleep]?.value).toBe('before_23')
    expect(draftA.reflection.value).toBe('草稿内容')

    // 2) 草稿 updatedAt 早于 log.lastSavedAt → 服务端记录
    storage().setItem(
      DRAFT_KEY_PREFIX + date,
      JSON.stringify({
        formVersion: 2,
        answers: { [QUESTION_IDS.sleep]: { value: 'before_23', origin: 'user' } },
        reflection: '草稿内容',
        updatedAt: dayjs().subtract(1, 'day').toISOString(),
      }),
    )
    const draftB = useCheckinDraft()
    draftB.load(date, draftForm(), log)
    expect(draftB.answers.value[QUESTION_IDS.sleep]?.value).toBe('after_01')
    expect(draftB.reflection.value).toBe('已保存内容')

    // 3) 无草稿 → 服务端记录
    storage().removeItem(DRAFT_KEY_PREFIX + date)
    const draftC = useCheckinDraft()
    draftC.load(date, draftForm(), log)
    expect(draftC.answers.value[QUESTION_IDS.sleep]?.value).toBe('after_01')
  })

  it('表单版本变化：草稿按题目 id 迁移，归档/失效答案清除并计数', () => {
    const date = '2026-11-01'
    storage().setItem(
      DRAFT_KEY_PREFIX + date,
      JSON.stringify({
        formVersion: 2,
        answers: {
          [QUESTION_IDS.sleep]: { value: 'before_23', origin: 'user' },
          [QUESTION_IDS.mood]: { value: 'good', origin: 'user' },
        },
        reflection: '',
        updatedAt: dayjs().toISOString(),
      }),
    )

    // 新版表单：归档心情题（并有一个无关的失效值场景单独验证）
    const formV3 = applyOps(draftForm(), [
      { op: 'archive_question', questionId: QUESTION_IDS.mood },
    ])
    formV3.version = 3

    const draft = useCheckinDraft()
    const cleared = draft.load(date, formV3, null)
    expect(cleared).toBe(1) // 心情题被归档 → 清除
    expect(draft.answers.value[QUESTION_IDS.sleep]?.value).toBe('before_23') // 按 id 保留
    expect(draft.answers.value[QUESTION_IDS.mood]).toBeUndefined()
    expect(draft.formVersion.value).toBe(3)

    // migrateAnswers 对失效选项值同样清除
    const migrated = migrateAnswers(draftForm(), {
      [QUESTION_IDS.sleep]: { value: 'nonsense', origin: 'user' },
      [QUESTION_IDS.water]: { value: 'enough', origin: 'user' },
    })
    expect(migrated.cleared).toBe(1)
    expect(migrated.answers[QUESTION_IDS.water]?.value).toBe('enough')
    expect(migrated.answers[QUESTION_IDS.sleep]).toBeUndefined()
  })

  it('showIf：子题答案本地保留，提交剔除；父题恢复后自动还原', () => {
    const draft = useCheckinDraft()
    const form = draftForm()
    draft.load('2026-11-01', form, null)

    draft.setAnswer(QUESTION_IDS.exercise, 'yes')
    draft.setAnswer(QUESTION_IDS.exMinutes, 30)

    let submission = draft.buildSubmission(form, 'checkin')
    expect(submission.answers[QUESTION_IDS.exMinutes]?.value).toBe(30)

    // 父题改回未记录 → 子题隐藏：可见性/提交中剔除，但本地保留
    draft.setAnswer(QUESTION_IDS.exercise, null)
    const minutesQuestion = findQuestion(form, QUESTION_IDS.exMinutes)!
    expect(isQuestionVisible(minutesQuestion, draft.answers.value)).toBe(false)
    expect(collectVisibleQuestions(form, draft.answers.value).some((q) => q.id === QUESTION_IDS.exMinutes)).toBe(false)
    submission = draft.buildSubmission(form, 'checkin')
    expect(submission.answers[QUESTION_IDS.exMinutes]).toBeUndefined()
    expect(draft.answers.value[QUESTION_IDS.exMinutes]?.value).toBe(30)

    // 父题恢复 → 子题答案自动还原
    draft.setAnswer(QUESTION_IDS.exercise, 'yes')
    submission = draft.buildSubmission(form, 'checkin')
    expect(submission.answers[QUESTION_IDS.exMinutes]?.value).toBe(30)
  })

  it('脏状态：载入即干净；修改变脏；保存后清零；取消选择回到未记录也干净', async () => {
    const draft = useCheckinDraft()
    const form = draftForm()
    draft.load('2026-11-01', form, makeLog())
    expect(draft.dirty.value).toBe(false)

    draft.setAnswer(QUESTION_IDS.sleep, '23_24')
    await nextTick() // 脏标记在 post 队列里更新
    expect(draft.dirty.value).toBe(true)

    draft.markSaved()
    expect(draft.dirty.value).toBe(false)

    // 重复设置同样的值不视为修改
    draft.setAnswer(QUESTION_IDS.sleep, '23_24')
    await nextTick()
    expect(draft.dirty.value).toBe(false)

    // 从未回答的题：选了又取消 = 回到未记录 → 干净
    draft.setAnswer(QUESTION_IDS.water, 'enough')
    await nextTick()
    expect(draft.dirty.value).toBe(true)
    draft.setAnswer(QUESTION_IDS.water, null)
    await nextTick()
    expect(draft.dirty.value).toBe(false)
  })

  it('自动保存：500ms 防抖写入本地草稿；载入触发的首次变更不写草稿', async () => {
    vi.useFakeTimers()
    const date = '2026-11-01'
    const draft = useCheckinDraft()
    draft.autosaveEnabled.value = true

    draft.load(date, draftForm(), null)
    await nextTick()
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS)
    expect(storage().getItem(DRAFT_KEY_PREFIX + date)).toBeNull() // 载入不触发写入

    draft.setAnswer(QUESTION_IDS.water, 'enough')
    await nextTick()
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS)

    const raw = storage().getItem(DRAFT_KEY_PREFIX + date)
    expect(raw).toBeTruthy()
    const saved = JSON.parse(raw!) as {
      formVersion: number
      answers: Record<string, { value: unknown }>
    }
    expect(saved.formVersion).toBe(2)
    expect(saved.answers[QUESTION_IDS.water]?.value).toBe('enough')
  })
})

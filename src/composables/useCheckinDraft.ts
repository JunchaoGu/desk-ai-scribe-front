/**
 * 今日打卡草稿（任务五·三）：状态、脏比较、本机自动保存与载入优先级。
 *
 * - 答案/复盘状态只存在这里；origin='user'/'default'（default 原样提交，不得悄悄改成 user）；
 * - 脏状态：与"最近一次保存/载入"的快照比较（未记录 null 与"从未回答"等价）；
 * - 自动保存：500ms 防抖写 localStorage，key = lifelog:draft:{date}，含 formVersion/updatedAt；
 * - 载入优先级：本地草稿（updatedAt 晚于 log.lastSavedAt 且 formVersion 一致）
 *   > 服务端已保存记录 > 默认值（origin='default'）/空；
 * - 表单版本变化：按题目 id 迁移（题目仍存在且答案仍有效才保留），返回被清除的数量；
 * - showIf：隐藏子题的答案始终保留在本地状态，只在"提交"时剔除。
 */
import { computed, getCurrentScope, onScopeDispose, ref, watch } from 'vue'
import dayjs from 'dayjs'
import type { Answer, AnswerValue, CheckinForm, CheckinSubmission, DailyLog, Question } from '@/api'

export const DRAFT_KEY_PREFIX = 'lifelog:draft:'
export const AUTOSAVE_DEBOUNCE_MS = 500

export interface DraftPayload {
  formVersion: number
  answers: Record<string, Answer>
  reflection: string
  updatedAt: string
}

/* ==================== 稳定序列化（脏比较用，键排序，与书写顺序无关） ==================== */

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const record = value as Record<string, unknown>
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`
}

/* ==================== showIf 可见性 ==================== */

/** 答案值是否命中 showIf.in（string 直接比对，string[] 任一命中） */
export function matchesCondition(value: unknown, inValues: string[]): boolean {
  if (value === null || value === undefined) return false
  if (Array.isArray(value)) return value.some((v) => inValues.includes(v))
  return (typeof value === 'string' || typeof value === 'number') && inValues.includes(String(value))
}

/** archived 不渲染；无 showIf 或父题答案命中条件才可见 */
export function isQuestionVisible(question: Question, answers: Record<string, Answer>): boolean {
  if (question.archived) return false
  if (!question.showIf) return true
  return matchesCondition(answers[question.showIf.questionId]?.value, question.showIf.in)
}

export function collectVisibleQuestions(
  form: CheckinForm,
  answers: Record<string, Answer>,
): Question[] {
  const out: Question[] = []
  for (const section of form.sections) {
    for (const question of section.questions) {
      if (isQuestionVisible(question, answers)) out.push(question)
    }
  }
  return out
}

/* ==================== 版本迁移 ==================== */

function findQuestion(form: CheckinForm, id: string): Question | undefined {
  for (const section of form.sections) {
    const question = section.questions.find((q) => q.id === id)
    if (question) return question
  }
  return undefined
}

/** 答案值在新表单里是否仍然有效（题型/选项/取值范围） */
function answerStillValid(question: Question, value: AnswerValue | null): boolean {
  if (value === null) return true
  switch (question.kind) {
    case 'single_choice':
      return typeof value === 'string' && question.options.some((o) => o.value === value)
    case 'multi_choice':
      return (
        Array.isArray(value) &&
        value.every((v) => typeof v === 'string' && question.options.some((o) => o.value === v))
      )
    case 'number':
      return (
        typeof value === 'number' &&
        (question.min === undefined || value >= question.min) &&
        (question.max === undefined || value <= question.max)
      )
    case 'text':
      return (
        typeof value === 'string' &&
        (question.maxLength === undefined || value.length <= question.maxLength)
      )
    case 'unsupported':
      return true
  }
}

/**
 * 按题目 id 迁移回答：题目不存在、已归档或值失效则丢弃；返回被清除的数量。
 */
export function migrateAnswers(
  form: CheckinForm,
  answers: Record<string, Answer>,
): { answers: Record<string, Answer>; cleared: number } {
  const next: Record<string, Answer> = {}
  let cleared = 0
  for (const [id, answer] of Object.entries(answers)) {
    const question = findQuestion(form, id)
    if (!question || question.archived || !answerStillValid(question, answer.value)) {
      cleared += 1
      continue
    }
    next[id] = { value: answer.value, origin: answer.origin }
  }
  return { answers: next, cleared }
}

/* ==================== localStorage 草稿 ==================== */

function draftKey(date: string): string {
  return `${DRAFT_KEY_PREFIX}${date}`
}

function readDraft(date: string): DraftPayload | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(draftKey(date))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object') return null
    const payload = parsed as DraftPayload
    if (
      typeof payload.formVersion !== 'number' ||
      payload.answers === null ||
      typeof payload.answers !== 'object' ||
      typeof payload.reflection !== 'string' ||
      typeof payload.updatedAt !== 'string'
    ) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

function writeDraft(date: string, payload: DraftPayload): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(draftKey(date), JSON.stringify(payload))
  } catch {
    /* 存储不可用/超限：草稿只影响本机恢复，静默失败 */
  }
}

/** 脏比较用的状态串：未记录（value=null）与"从未回答"等价 */
function stateString(answers: Record<string, Answer>, reflection: string): string {
  const normalized: Record<string, Answer> = {}
  for (const [id, answer] of Object.entries(answers)) {
    if (answer.value !== null) normalized[id] = answer
  }
  return stableStringify({ answers: normalized, reflection })
}

/* ==================== 组合式函数 ==================== */

export function useCheckinDraft() {
  const answers = ref<Record<string, Answer>>({})
  const reflection = ref('')
  const date = ref<string | null>(null)
  const formVersion = ref<number | null>(null)
  const dirty = ref(false)
  /** 由面板按 mode 设置（readonly 不写草稿） */
  const autosaveEnabled = ref(false)

  let snapshot = ''
  let skipAutosave = false
  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  /** 已作答数（值非 null；供面板"已答 X/Y"使用，Y 由面板按可见题目计算） */
  const answeredCount = computed(
    () => Object.values(answers.value).filter((a) => a.value !== null).length,
  )

  function setAnswer(
    id: string,
    value: AnswerValue | null,
    origin: 'user' | 'default' = 'user',
  ): void {
    if (value === null) {
      // 取消选择 = 回到未记录：直接移除（与"从未回答"等价，脏比较与提交结果一致）
      if (!(id in answers.value)) return
      const next = { ...answers.value }
      delete next[id]
      answers.value = next
      return
    }
    answers.value = { ...answers.value, [id]: { value, origin } }
  }

  function setReflection(text: string): void {
    reflection.value = text
  }

  /** 保存成功后调用：当前状态成为新快照（脏清零），并立即写一次草稿 */
  function markSaved(): void {
    snapshot = stateString(answers.value, reflection.value)
    dirty.value = false
    flush()
  }

  /** 立即把当前状态写入本机草稿（防抖之外：保存成功、页面离开前） */
  function flush(): void {
    const d = date.value
    const version = formVersion.value
    if (d === null || version === null) return
    writeDraft(d, {
      formVersion: version,
      answers: answers.value,
      reflection: reflection.value,
      updatedAt: dayjs().toISOString(),
    })
  }

  /**
   * 载入某一天的草稿状态；返回因表单版本调整被清除的回答数（>0 时面板应提示）。
   * 优先级：本地草稿（版本一致且晚于上次保存，或版本变化时按 id 迁移）
   * > 服务端已保存记录（按 id 过滤，改题后已有答案保留）> 默认值/空。
   */
  function load(dateStr: string, form: CheckinForm, log: DailyLog | null): number {
    let nextAnswers: Record<string, Answer> = {}
    let nextReflection = ''
    let cleared = 0
    let seeded = false

    const draft = readDraft(dateStr)
    if (draft && draft.formVersion !== form.version) {
      // 表单版本变化：按题目 id 迁移本地草稿，失效丢弃并计数
      const migrated = migrateAnswers(form, draft.answers)
      nextAnswers = migrated.answers
      nextReflection = draft.reflection
      cleared = migrated.cleared
      seeded = true
    } else if (draft && (!log || dayjs(draft.updatedAt).isAfter(dayjs(log.lastSavedAt)))) {
      nextAnswers = draft.answers
      nextReflection = draft.reflection
      seeded = true
    } else if (log) {
      // 服务端记录（含"改题后表单版本不一致"情形，均按 id 保留有效答案）
      nextAnswers = migrateAnswers(form, log.answers).answers
      nextReflection = log.reflection
      seeded = true
    }

    if (!seeded) {
      // 无草稿、无日志：只对带 defaultValue 的题目预选（origin='default'，原样提交）
      for (const section of form.sections) {
        for (const question of section.questions) {
          if (question.archived) continue
          const defaultValue =
            question.kind === 'single_choice' || question.kind === 'multi_choice'
              ? question.defaultValue
              : undefined
          if (defaultValue !== undefined) {
            nextAnswers[question.id] = { value: defaultValue, origin: 'default' }
          }
        }
      }
    }

    date.value = dateStr
    formVersion.value = form.version
    skipAutosave = true
    answers.value = nextAnswers
    reflection.value = nextReflection
    snapshot = stateString(nextAnswers, nextReflection)
    dirty.value = false
    return cleared
  }

  /**
   * 构造提交：只包含当前可见题目；未回答的可见题为 { value: null, origin: 'user' }；
   * 隐藏子题的答案被剔除（但仍保留在本地状态里，父题恢复后自动还原）。
   */
  function buildSubmission(form: CheckinForm, source: 'checkin' | 'makeup'): CheckinSubmission {
    const submission: Record<string, Answer> = {}
    for (const question of collectVisibleQuestions(form, answers.value)) {
      const answer = answers.value[question.id]
      submission[question.id] =
        answer && answer.value !== null
          ? { value: answer.value, origin: answer.origin }
          : { value: null, origin: 'user' }
    }
    return {
      formVersion: form.version,
      answers: submission,
      reflection: reflection.value,
      source,
    }
  }

  // 脏比较 + 500ms 防抖自动保存（载入触发的首次 flush 跳过，避免覆盖草稿时间戳）
  watch(
    [answers, reflection],
    () => {
      dirty.value = stateString(answers.value, reflection.value) !== snapshot
      if (!autosaveEnabled.value || date.value === null || formVersion.value === null) return
      if (skipAutosave) {
        skipAutosave = false
        return
      }
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        flush()
      }, AUTOSAVE_DEBOUNCE_MS)
    },
    { flush: 'post' },
  )

  // 页面离开前兜底写一次草稿（避免 500ms 防抖内最后几个字丢失）
  const stopAutosaveWatch = watch(autosaveEnabled, (enabled) => {
    if (typeof window === 'undefined') return
    if (enabled) window.addEventListener('beforeunload', flush)
    else window.removeEventListener('beforeunload', flush)
  })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      stopAutosaveWatch()
      if (typeof window !== 'undefined') window.removeEventListener('beforeunload', flush)
      if (debounceTimer) clearTimeout(debounceTimer)
    })
  }

  return {
    answers,
    reflection,
    date,
    formVersion,
    dirty,
    autosaveEnabled,
    answeredCount,
    setAnswer,
    setReflection,
    markSaved,
    flush,
    load,
    buildSubmission,
  }
}

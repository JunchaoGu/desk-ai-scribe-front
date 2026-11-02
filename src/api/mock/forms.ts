/**
 * 动态问卷 v1/v2 快照与改题提案的 apply/revert 逻辑（仅 mock 内存实现，契约【四】）。
 *
 * - v1：2026-01-01 起生效（系统创建，5 道计分题 + 2 道选填）；
 * - v2：2026-08-01 起生效（教练新增"今天心情如何？"仅记录题）；
 * - v1/v2 都保存为快照：历史日期回放展示当时的表单，而非当前表单；
 * - applyFormChange：应用提案 → version+1、updatedBy='coach'；revert：回到上一个版本内容。
 */
import { ApiError } from '../errors'
import type {
  CheckinForm,
  FormOp,
  FormSection,
  FormVersionInfo,
  Question,
  ReflectionConfig,
} from '../types'

export const QUESTION_IDS = {
  sleep: 'q-sleep',
  exercise: 'q-exercise',
  alcohol: 'q-alcohol',
  water: 'q-water',
  study: 'q-study',
  mood: 'q-mood',
  exMinutes: 'q-ex-minutes',
  alcoholDetail: 'q-alcohol-detail',
  meditation: 'q-meditation',
} as const

export const SECTION_IDS = { main: 'sec-main', extra: 'sec-extra' } as const

const REFLECTION: ReflectionConfig = {
  enabled: true,
  label: '今日复盘',
  placeholder: '可选提示：今天做得好的地方？哪里可以改进？明天重点是什么？',
  maxLength: 2000,
}

const MOOD_QUESTION: Question = {
  id: QUESTION_IDS.mood,
  kind: 'single_choice',
  prompt: '今天心情如何？',
  hint: '仅记录，不计分',
  icon: 'smile',
  options: [
    { value: 'good', label: '不错', tone: 'good' },
    { value: 'ok', label: '一般', tone: 'neutral' },
    { value: 'bad', label: '糟糕', tone: 'warn' },
  ],
}

/** 教练提案示例：新增冥想记录题（不含 habitId → 不影响评分） */
export const MEDITATION_QUESTION: Question = {
  id: QUESTION_IDS.meditation,
  kind: 'single_choice',
  prompt: '今天冥想了吗？',
  hint: '仅记录，不计分',
  icon: 'flower-2',
  options: [
    { value: 'yes', label: '是', tone: 'good' },
    { value: 'no', label: '否', tone: 'neutral' },
  ],
}

const BASE_SECTIONS: FormSection[] = [
  {
    id: SECTION_IDS.main,
    title: '今日选择',
    questions: [
      {
        id: QUESTION_IDS.sleep,
        kind: 'single_choice',
        prompt: '昨晚几点睡的？',
        icon: 'moon',
        habitId: 'sleep',
        options: [
          { value: 'before_23', label: '23:00 前', tone: 'good' },
          { value: '23_24', label: '23:00–24:00', tone: 'neutral' },
          { value: '00_01', label: '00:00–01:00', tone: 'warn' },
          { value: 'after_01', label: '01:00 后', tone: 'warn' },
        ],
      },
      {
        id: QUESTION_IDS.exercise,
        kind: 'single_choice',
        prompt: '今天健身/运动了吗？',
        icon: 'dumbbell',
        habitId: 'exercise',
        options: [
          { value: 'yes', label: '是', tone: 'good' },
          { value: 'no', label: '否', tone: 'warn' },
        ],
      },
      {
        id: QUESTION_IDS.alcohol,
        kind: 'single_choice',
        prompt: '今天喝酒了吗？',
        icon: 'wine',
        habitId: 'alcohol',
        options: [
          { value: 'none', label: '没喝', tone: 'good' },
          { value: 'light', label: '小酌', tone: 'neutral' },
          { value: 'heavy', label: '喝多了', tone: 'warn' },
        ],
      },
      {
        id: QUESTION_IDS.water,
        kind: 'single_choice',
        prompt: '今天喝水够吗？',
        icon: 'glass-water',
        habitId: 'water',
        options: [
          { value: 'enough', label: '够了', tone: 'good' },
          { value: 'almost', label: '差不多', tone: 'neutral' },
          { value: 'not_enough', label: '不够', tone: 'warn' },
        ],
      },
      {
        id: QUESTION_IDS.study,
        kind: 'single_choice',
        prompt: '今天学习了吗？',
        icon: 'book-open',
        habitId: 'study',
        options: [
          { value: 'none', label: '没有', tone: 'warn' },
          { value: 'lt_1h', label: '1 小时内', tone: 'neutral' },
          { value: '1_2h', label: '1–2 小时', tone: 'neutral' },
          { value: 'gt_2h', label: '2 小时以上', tone: 'good' },
        ],
      },
    ],
  },
  {
    id: SECTION_IDS.extra,
    title: '补充（选填）',
    questions: [
      {
        id: QUESTION_IDS.exMinutes,
        kind: 'number',
        prompt: '运动了多少分钟？',
        unit: '分钟',
        min: 0,
        max: 300,
        step: 5,
        placeholder: '例如 30',
        habitId: 'exercise',
        showIf: { questionId: QUESTION_IDS.exercise, in: ['yes'] },
      },
      {
        id: QUESTION_IDS.alcoholDetail,
        kind: 'text',
        prompt: '喝了什么、和谁？',
        placeholder: '比如：和朋友聚餐，喝了 2 杯啤酒',
        maxLength: 200,
        showIf: { questionId: QUESTION_IDS.alcohol, in: ['light', 'heavy'] },
      },
    ],
  },
]

/** 表单 v1 快照：2026-01-01 起生效 */
export const FORM_V1: CheckinForm = {
  version: 1,
  updatedAt: '2026-01-01T00:00:00+08:00',
  updatedBy: 'system',
  sections: BASE_SECTIONS.map((s) => ({ ...s, questions: s.questions.map((q) => ({ ...q })) })),
  reflection: REFLECTION,
}

/** 表单 v2 快照：2026-08-01 起生效，新增心情题（仅记录） */
export const FORM_V2: CheckinForm = {
  version: 2,
  updatedAt: '2026-08-01T00:00:00+08:00',
  updatedBy: 'coach',
  sections: [
    {
      ...BASE_SECTIONS[0],
      questions: [...BASE_SECTIONS[0].questions.map((q) => ({ ...q })), MOOD_QUESTION],
    },
    { ...BASE_SECTIONS[1], questions: BASE_SECTIONS[1].questions.map((q) => ({ ...q })) },
  ],
  reflection: REFLECTION,
}

export const INITIAL_FORM_HISTORY: FormVersionInfo[] = [
  { version: 1, updatedAt: FORM_V1.updatedAt, updatedBy: 'system', summary: '初始打卡问卷（5 道计分题 + 2 道选填）' },
  { version: 2, updatedAt: FORM_V2.updatedAt, updatedBy: 'coach', summary: '新增「今天心情如何？」仅记录题' },
]

/** 版本快照表：version → 表单内容（apply/revert 时同步维护） */
export function createFormSnapshots(): Map<number, CheckinForm> {
  return new Map([
    [FORM_V1.version, cloneForm(FORM_V1)],
    [FORM_V2.version, cloneForm(FORM_V2)],
  ])
}

export function cloneForm(form: CheckinForm): CheckinForm {
  return structuredClone(form)
}

function findQuestion(form: CheckinForm, questionId: string): Question {
  for (const section of form.sections) {
    const question = section.questions.find((q) => q.id === questionId)
    if (question) return question
  }
  throw new ApiError(`题目 ${questionId} 不存在，提案无法应用`)
}

/** 把一组 ops 应用到表单副本（不修改原对象），供 applyFormChange 使用 */
export function applyOps(form: CheckinForm, ops: FormOp[]): CheckinForm {
  const next = cloneForm(form)
  for (const op of ops) {
    switch (op.op) {
      case 'add_question': {
        const section = next.sections.find((s) => s.id === op.sectionId)
        if (!section) throw new ApiError(`分区 ${op.sectionId} 不存在，提案无法应用`)
        if (op.index !== undefined) section.questions.splice(op.index, 0, op.question)
        else section.questions.push(op.question)
        break
      }
      case 'update_question': {
        const question = findQuestion(next, op.questionId)
        Object.assign(question, op.patch)
        break
      }
      case 'archive_question': {
        findQuestion(next, op.questionId).archived = true
        break
      }
      case 'reorder': {
        const section = next.sections.find((s) => s.id === op.sectionId)
        if (!section) throw new ApiError(`分区 ${op.sectionId} 不存在，提案无法应用`)
        const ordered = op.questionIds
          .map((id) => section.questions.find((q) => q.id === id))
          .filter((q): q is Question => q !== undefined)
        const rest = section.questions.filter((q) => !op.questionIds.includes(q.id))
        section.questions = [...ordered, ...rest]
        break
      }
      case 'update_reflection': {
        next.reflection = { ...next.reflection, ...op.patch }
        break
      }
    }
  }
  return next
}

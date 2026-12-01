/**
 * 运行时校验（zod，契约【二】）：mock 与 http 两种实现的返回值都经过这里的同一套解析
 * （让 mock 也"吃狗粮"——mock 构造的数据同样要被自己用到的校验器验证）。
 *
 * 策略：
 * - 表单逐题校验：单个题目校验失败或 kind 未知 → 降级为 kind:'unsupported'（保留 id 与 prompt），
 *   不让整个表单失败；
 * - section 或 reflection 结构损坏 → 整个表单报错，错误信息可读（path + message）。
 */
import { z } from 'zod'
import type { CheckinForm, DailyPlan, FormChangeProposal, Question, SaveResult } from './types'

/* ==================== 题目 ==================== */

const questionOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
  emoji: z.string().optional(),
  tone: z.enum(['good', 'neutral', 'warn']).optional(),
})

const baseFields = {
  id: z.string().min(1),
  prompt: z.string().min(1),
  hint: z.string().optional(),
  icon: z.string().optional(),
  habitId: z.string().optional(),
  showIf: z
    .object({ questionId: z.string().min(1), in: z.array(z.string()) })
    .optional(),
  archived: z.boolean().optional(),
}

const questionSchema = z.discriminatedUnion('kind', [
  z.object({
    ...baseFields,
    kind: z.literal('single_choice'),
    options: z.array(questionOptionSchema).min(1),
    defaultValue: z.string().optional(),
  }),
  z.object({
    ...baseFields,
    kind: z.literal('multi_choice'),
    options: z.array(questionOptionSchema).min(1),
    defaultValue: z.array(z.string()).optional(),
  }),
  z.object({
    ...baseFields,
    kind: z.literal('number'),
    unit: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().optional(),
    placeholder: z.string().optional(),
  }),
  z.object({
    ...baseFields,
    kind: z.literal('text'),
    placeholder: z.string().optional(),
    maxLength: z.number().optional(),
  }),
])

let fallbackSeq = 0

/**
 * 单题解析：校验失败或 kind 未知 → 降级为 unsupported（保留 id 与 prompt），不抛错。
 * 完全无法解析（非对象）时给占位 id。
 */
export function parseQuestion(raw: unknown): Question {
  if (typeof raw !== 'object' || raw === null) {
    fallbackSeq += 1
    return { id: `unsupported-${fallbackSeq}`, prompt: '', kind: 'unsupported' }
  }
  const parsed = questionSchema.safeParse(raw)
  if (parsed.success) return parsed.data
  const anyLike = raw as { id?: unknown; prompt?: unknown; kind?: unknown }
  fallbackSeq += 1
  return {
    id: typeof anyLike.id === 'string' && anyLike.id !== '' ? anyLike.id : `unsupported-${fallbackSeq}`,
    prompt: typeof anyLike.prompt === 'string' ? anyLike.prompt : '',
    kind: 'unsupported',
    rawKind: typeof anyLike.kind === 'string' ? anyLike.kind : undefined,
  }
}

/* ==================== 表单 ==================== */

const sectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  questions: z.array(z.unknown()).transform((items) => items.map((q) => parseQuestion(q))),
})

const reflectionSchema = z.object({
  enabled: z.boolean(),
  label: z.string(),
  placeholder: z.string().optional(),
  maxLength: z.number().int().positive(),
})

const checkinFormSchema = z.object({
  version: z.number().int().nonnegative(),
  updatedAt: z.string().min(1),
  updatedBy: z.enum(['user', 'coach', 'system']),
  sections: z.array(sectionSchema).min(1),
  reflection: reflectionSchema,
})

/** 把 zod 错误转成可读信息：`path: message`，最多取前 5 条 */
function formatIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || '(表单根)'}: ${issue.message}`)
    .join('；')
}

/** 解析表单：结构损坏整体报错（可读信息）；题目级问题已在 parseQuestion 降级 */
export function parseCheckinForm(raw: unknown): CheckinForm {
  const parsed = checkinFormSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`[schema] 打卡表单数据校验失败：${formatIssues(parsed.error)}`)
  }
  return parsed.data
}

/* ==================== 改题提案 ==================== */

const formOpSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add_question'),
    sectionId: z.string().min(1),
    index: z.number().int().nonnegative().optional(),
    question: z.unknown().transform((q) => parseQuestion(q)),
  }),
  z.object({
    op: z.literal('update_question'),
    questionId: z.string().min(1),
    patch: z.record(z.string(), z.unknown()),
  }),
  z.object({
    op: z.literal('archive_question'),
    questionId: z.string().min(1),
  }),
  z.object({
    op: z.literal('reorder'),
    sectionId: z.string().min(1),
    questionIds: z.array(z.string()),
  }),
  z.object({
    op: z.literal('update_reflection'),
    patch: z.object({
      enabled: z.boolean().optional(),
      label: z.string().optional(),
      placeholder: z.string().optional(),
      maxLength: z.number().int().positive().optional(),
    }),
  }),
])

const formChangeProposalSchema = z.object({
  id: z.string().min(1),
  summary: z.string(),
  reason: z.string(),
  diffLines: z.array(
    z.object({ type: z.enum(['add', 'modify', 'archive', 'reorder']), text: z.string() }),
  ),
  ops: z.array(formOpSchema),
  effectiveFrom: z.enum(['today', 'tomorrow']),
  status: z.enum(['pending', 'applied', 'rejected', 'reverted', 'expired']),
  resultingVersion: z.number().int().positive().optional(),
})

export function parseFormChangeProposal(raw: unknown): FormChangeProposal {
  const parsed = formChangeProposalSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`[schema] 改题提案数据校验失败：${formatIssues(parsed.error)}`)
  }
  // patch 字段的宽松结构（Record<string, unknown>）与 Partial<Question> 结构兼容，
  // 由 zod 已校验过键值形态，这里收窄为契约类型。
  return parsed.data as unknown as FormChangeProposal
}

/* ==================== 保存结果 ==================== */

const dailyScoreSchema = z.object({
  date: z.string().min(1),
  total: z.number().nullable(),
  byHabit: z.record(z.string(), z.number().nullable()),
  deductions: z.array(
    z.object({ habitId: z.string(), points: z.number(), reason: z.string() }),
  ),
  ruleVersion: z.number().int().nonnegative(),
  isKeyDay: z.boolean(),
})

const saveResultSchema = z.object({
  score: dailyScoreSchema,
  feedback: z.string().optional(),
  savedAt: z.string().min(1),
  saveCount: z.number().int().positive(),
})

export function parseSaveResult(raw: unknown): SaveResult {
  const parsed = saveResultSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`[schema] 保存结果数据校验失败：${formatIssues(parsed.error)}`)
  }
  return parsed.data
}

/* ==================== 今日规划便签 ==================== */

const dailyPlanSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string(),
  updatedAt: z.string().min(1),
})

/** 单张便签：结构损坏抛错（mock/http 共用） */
export function parseDailyPlan(raw: unknown): DailyPlan {
  const parsed = dailyPlanSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`[schema] 今日规划数据校验失败：${formatIssues(parsed.error)}`)
  }
  return parsed.data
}

/**
 * 历史便签列表：单条损坏时跳过该条，避免一张坏便签拖垮整个历史栏；
 * 整体不是数组时仍然报错。
 */
export function parseDailyPlanList(raw: unknown): DailyPlan[] {
  const parsed = z.array(z.unknown()).safeParse(raw)
  if (!parsed.success) {
    throw new Error(`[schema] 历史便签数据校验失败：${formatIssues(parsed.error)}`)
  }
  return parsed.data.flatMap((item) => {
    const plan = dailyPlanSchema.safeParse(item)
    return plan.success ? [plan.data] : []
  })
}

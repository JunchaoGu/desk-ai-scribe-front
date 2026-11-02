<script setup lang="ts">
/**
 * 今日打卡面板（任务五·二）：由后端下发的 CheckinForm 驱动的动态问卷。
 *
 * - 头部：标题（日期+周几）、补卡标识、日期导航（仅今天与最近 3 天）、
 *   表单版本（vN）与「让教练调整题目」入口；
 * - 状态行：已答 X/Y（只统计当前可见题目）+ 保存状态文案 + 草稿提示；
 * - 分区渲染可见题目：archived 不渲染、showIf 子题带展开动画、
 *   隐藏子题的答案保留在本地状态（提交时剔除，父题恢复后自动还原）；
 * - 今日复盘：自适应高度最少 4 行、右下角字数计数、maxLength 超限禁止输入；
 * - 吸底保存栏：Ctrl+Enter 保存、保存中整体只读灰态、行内错误（file_locked 专用文案）、
 *   每次保存成功都弹 SaveResultModal（单实例，saveCount 递增）；
 * - 保存成功后表单内容/滚动/焦点完全不变；
 * - 三态：骨架 / 错误重试（含 schema 损坏可读原因）/ 无题目空状态。
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { NButton, NInput, useMessage } from 'naive-ui'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Wand2 } from 'lucide-vue-next'
import { api } from '@/api'
import type { AnswerValue, CheckinForm, DailyLog, Question, SaveResult } from '@/api'
import { useCheckinStore } from '@/stores/checkin'
import { useHabitsStore } from '@/stores/habits'
import { addDays, getWeekday, todayStr } from '@/lib/date'
import { toErrorMessage } from '@/lib/error'
import { collectVisibleQuestions, useCheckinDraft } from '@/composables/useCheckinDraft'
import ErrorBlock from '@/components/common/ErrorBlock.vue'
import QuestionRenderer from './QuestionRenderer.vue'
import SaveResultModal from './SaveResultModal.vue'

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

/** 核心习惯：影响目标的关键指标，默认展开 */
const CORE_HABIT_IDS = new Set(['sleep', 'exercise', 'study'])
/** 次要题 id：默认折叠 */
const SECONDARY_QUESTION_IDS = new Set(['q-alcohol', 'q-water', 'q-mood'])

const REFLECTION_TIPS = [
  '今天做得好的地方？',
  '哪里可以改进？',
  '明天重点是什么？',
] as const

type QuestionTier = 'core' | 'secondary' | 'supplement'

function questionTier(q: Question): QuestionTier {
  if (q.showIf) return 'supplement'
  if (q.habitId && CORE_HABIT_IDS.has(q.habitId) && q.kind === 'single_choice') return 'core'
  if (SECONDARY_QUESTION_IDS.has(q.id)) return 'secondary'
  if (q.habitId && CORE_HABIT_IDS.has(q.habitId)) return 'supplement'
  if (q.kind === 'number' || q.kind === 'text') return 'supplement'
  return 'secondary'
}

const props = withDefaults(
  defineProps<{
    /** 指定打卡日期（日记忆卡编辑模式复用）；缺省为今天 */
    date?: string
    /** 嵌入抽屉等容器时隐藏日期前后导航与「让教练调整题目」入口 */
    embedded?: boolean
    /** 被抽屉遮挡时挂起全局 Ctrl+Enter 保存（避免首页面板在抽屉背后误触发） */
    suspended?: boolean
  }>(),
  { date: undefined, embedded: false, suspended: false },
)

const emit = defineEmits<{ 'open-day': [date: string] }>()

const router = useRouter()
const message = useMessage()
/** 保存路径共用 store（isSaving/error/lastSaved 事件）；表单与日志为本组件私有状态，
 *  以便日记忆卡抽屉与首页面板同时存在时互不串台 */
const checkin = useCheckinStore()
const habitsStore = useHabitsStore()
const draft = useCheckinDraft()

const today = todayStr()
/** 补卡窗口下限：今天与最近 3 天 */
const minDate = addDays(today, -3)
const activeDate = ref(props.date ?? today)

const form = ref<CheckinForm | null>(null)
const log = ref<DailyLog | null>(null)
const mode = ref<'today' | 'makeup' | 'readonly' | null>(null)
const isLoading = ref(false)
const loadError = ref<string | null>(null)

const readonly = computed(() => mode.value === 'readonly')
const saving = computed(() => checkin.isSaving)

const visibleQuestions = computed(() =>
  form.value ? collectVisibleQuestions(form.value, draft.answers.value) : [],
)

const answeredCount = computed(
  () => visibleQuestions.value.filter((q) => draft.answers.value[q.id]?.value != null).length,
)

/** 全表单（不含 archived）题目总数：为 0 时显示空状态引导 */
const totalRenderableQuestions = computed(
  () =>
    form.value?.sections.reduce(
      (n, s) => n + s.questions.filter((q) => !q.archived).length,
      0,
    ) ?? 0,
)

const titleDate = computed(() => {
  const d = dayjs(activeDate.value)
  return `${d.format('M月D日')} ${WEEKDAY_NAMES[getWeekday(activeDate.value) - 1]}`
})

const dirty = computed(() => draft.dirty.value)

/** 保存状态文案：脏 > 未保存 > 已保存 · 第 N 次 · hh:mm */
const saveStatus = computed(() => {
  if (dirty.value) return '有未保存的修改'
  const currentLog = log.value
  if (!currentLog) return '尚未保存'
  return `已保存 · 第 ${currentLog.saveCount} 次 · ${dayjs(currentLog.lastSavedAt).format('HH:mm')}`
})

const isSchemaError = computed(() => (loadError.value ?? '').includes('[schema]'))

/* ---------- 日期切换与题目调整 ---------- */

async function switchDate(date: string): Promise<void> {
  activeDate.value = date
  isLoading.value = true
  loadError.value = null
  try {
    const result = await api.getCheckinForm(date)
    form.value = result.form
    log.value = result.log
    mode.value = result.mode
    if (form.value) {
      const cleared = draft.load(date, form.value, result.log)
      if (cleared > 0) message.warning(`有 ${cleared} 项回答因题目调整被清除`)
    }
  } catch (e) {
    loadError.value = toErrorMessage(e)
  } finally {
    isLoading.value = false
  }
}

function goPrev(): void {
  if (isLoading.value || activeDate.value <= minDate) return
  void switchDate(addDays(activeDate.value, -1))
}

function goNext(): void {
  if (isLoading.value || activeDate.value >= today) return
  void switchDate(addDays(activeDate.value, 1))
}

function goCoach(): void {
  void router.push({ path: '/coach', query: { prefill: '我想调整今日打卡的题目：' } })
}

function goCoachEmpty(): void {
  void router.push({ path: '/coach' })
}

/* ---------- 保存 ---------- */

const saveBtnEl = ref<InstanceType<typeof NButton> | null>(null)
const saveError = ref<string | null>(null)
const showResult = ref(false)
const saveResult = ref<SaveResult | null>(null)

async function saveErrorMessage(): Promise<string> {
  try {
    const status = await api.getDataStatus()
    if (status.state === 'file_locked') return '请先关闭 Excel 后重试'
  } catch {
    /* 状态查询失败时退回通用文案 */
  }
  return checkin.error ?? '保存失败，请重试'
}

async function submit(): Promise<void> {
  if (saving.value || readonly.value || isLoading.value || !form.value) return
  saveError.value = null
  const submission = draft.buildSubmission(
    form.value,
    mode.value === 'makeup' ? 'makeup' : 'checkin',
  )
  const result = await checkin.save(activeDate.value, submission)
  if (result) {
    draft.markSaved()
    // 以服务端返回为准刷新本地日志（保存次数/最后保存时间）
    try {
      const day = await api.getDay(activeDate.value)
      if (day.log) log.value = day.log
    } catch {
      /* 刷新失败不影响保存成功提示 */
    }
    saveResult.value = result
    showResult.value = true
  } else {
    saveError.value = await saveErrorMessage()
    message.error(saveError.value)
  }
}

/** 弹窗关闭后把焦点还给「保存」按钮 */
function focusSave(): void {
  saveBtnEl.value?.$el?.focus()
}

/* ---------- 键盘（Ctrl/Cmd+Enter 保存） ---------- */

function onGlobalKeydown(event: KeyboardEvent): void {
  if (showResult.value || props.suspended) return
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    void submit()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  void switchDate(activeDate.value)
  void habitsStore.load()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
})

// readonly 模式下不写本机草稿（也不监听 beforeunload）
watch(
  readonly,
  (value) => {
    draft.autosaveEnabled.value = !value
  },
  { immediate: true },
)

// 教练提案应用/撤销后：重新加载表单；draft.load 会按题目 id 迁移草稿并提示清除项
watch(
  () => checkin.formChanged,
  (event) => {
    if (event) void switchDate(activeDate.value)
  },
)

/* ---------- 渲染辅助 ---------- */

const secondaryOpen = ref(false)

const coreQuestions = computed(() =>
  visibleQuestions.value.filter((q) => questionTier(q) === 'core'),
)
const secondaryQuestions = computed(() =>
  visibleQuestions.value.filter((q) => questionTier(q) === 'secondary'),
)
const supplementQuestions = computed(() =>
  visibleQuestions.value.filter((q) => questionTier(q) === 'supplement'),
)

const reflectionConfig = computed(() => form.value?.reflection)
const reflectionText = computed(() => draft.reflection.value)

function setReflectionText(text: string): void {
  draft.setReflection(text)
}

function appendReflectionTip(tip: string): void {
  const current = draft.reflection.value.trim()
  if (!current) {
    draft.setReflection(`${tip}\n`)
    return
  }
  if (current.includes(tip)) return
  draft.setReflection(`${current}\n${tip}\n`)
}

function onAnswerUpdate(questionId: string, value: AnswerValue | null): void {
  draft.setAnswer(questionId, value)
}
</script>

<template>
  <section
    class="checkin-panel relative flex flex-col rounded-lg border border-border-1 bg-surface-1"
    aria-label="今日打卡"
  >
    <!-- 骨架 -->
    <div v-if="!form && (isLoading || !loadError)" class="flex flex-col gap-3 p-4">
      <div class="skeleton-pulse h-6 w-56" aria-hidden="true" />
      <div class="skeleton-pulse h-4 w-full" aria-hidden="true" />
      <div class="skeleton-pulse h-4 w-3/4" aria-hidden="true" />
      <div class="skeleton-pulse h-10 w-full" aria-hidden="true" />
      <div class="skeleton-pulse h-10 w-full" aria-hidden="true" />
    </div>

    <!-- 错误（含 schema 整体损坏：展示可读原因） -->
    <div v-else-if="!form && loadError" class="p-4">
      <ErrorBlock
        :error="loadError"
        :title="isSchemaError ? '打卡表单数据校验失败' : '加载失败'"
        @retry="switchDate(activeDate)"
      />
    </div>

    <!-- 无题目空状态：引导去教练页 -->
    <div
      v-else-if="form && totalRenderableQuestions === 0"
      class="flex flex-col items-center gap-3 px-4 py-10"
    >
      <p class="text-sm text-text-2">今天还没有打卡题目</p>
      <NButton type="primary" size="small" @click="goCoachEmpty">
        去教练页让 AI 帮你设计题目
      </NButton>
    </div>

    <template v-else-if="form">
      <!-- 头部 -->
      <header
        class="flex flex-wrap items-center justify-between gap-3 border-b border-border-1 p-4 pb-3"
      >
        <div class="flex items-center gap-2">
          <h2 class="text-lg font-semibold text-text-1">今日打卡 · {{ titleDate }}</h2>
          <span v-if="mode === 'makeup'" class="q-badge q-badge--makeup">补卡</span>
        </div>
        <div class="flex items-center gap-2">
          <template v-if="!embedded">
            <NButton
              quaternary
              circle
              size="tiny"
              :disabled="isLoading || activeDate <= minDate"
              aria-label="前一天"
              @click="goPrev"
            >
              <template #icon><ChevronLeft :size="16" /></template>
            </NButton>
            <NButton
              quaternary
              circle
              size="tiny"
              :disabled="isLoading || activeDate >= today"
              aria-label="后一天"
              @click="goNext"
            >
              <template #icon><ChevronRight :size="16" /></template>
            </NButton>
            <span class="ml-2 text-xs text-text-3">v{{ form.version }}</span>
            <NButton quaternary size="tiny" @click="goCoach">
              <template #icon><Wand2 :size="14" /></template>
              让教练调整题目
            </NButton>
          </template>
        </div>
      </header>

      <!-- readonly 提示 -->
      <div v-if="readonly" class="q-banner-info mx-4 mt-3" role="note">
        该日期超出最近 3 天补卡范围，仅可查看
      </div>

      <!-- 状态行：已答 X/Y（只统计可见题目）+ 保存状态 + 草稿提示 -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <div class="flex items-center gap-3 text-xs">
          <span class="text-text-2">
            已答
            <strong class="tabular-nums text-text-1"
              >{{ answeredCount }}/{{ visibleQuestions.length }}</strong
            >
          </span>
          <span class="h-3 w-px bg-border-1" aria-hidden="true" />
          <span :class="dirty ? 'text-warning' : 'text-text-3'">{{ saveStatus }}</span>
        </div>
        <span class="text-xs text-text-3">草稿已自动保存在本机</span>
      </div>

      <!-- 问卷主体：核心展开 / 次要折叠 / 补充+复盘置底 -->
      <fieldset :disabled="readonly || saving" class="q-fieldset">
        <section v-if="coreQuestions.length > 0" class="q-section">
          <h3 class="q-section-title">核心习惯</h3>
          <p class="q-section-desc">睡眠 · 运动 · 学习，影响你目标的关键指标</p>
          <TransitionGroup name="q-expand" tag="div" class="q-section-questions">
            <div v-for="q in coreQuestions" :key="q.id" class="q-question q-question--core">
              <QuestionRenderer
                :question="q"
                :value="draft.answers.value[q.id]?.value ?? null"
                :origin="draft.answers.value[q.id]?.origin ?? 'user'"
                @update="(v) => onAnswerUpdate(q.id, v)"
              />
            </div>
          </TransitionGroup>
        </section>

        <section v-if="secondaryQuestions.length > 0" class="q-section q-section--secondary">
          <button
            type="button"
            class="q-fold-toggle"
            :aria-expanded="secondaryOpen"
            @click="secondaryOpen = !secondaryOpen"
          >
            <span>次要记录 · {{ secondaryQuestions.length }} 项</span>
            <component :is="secondaryOpen ? ChevronUp : ChevronDown" :size="16" aria-hidden="true" />
          </button>
          <TransitionGroup
            v-if="secondaryOpen"
            name="q-expand"
            tag="div"
            class="q-section-questions"
          >
            <div
              v-for="q in secondaryQuestions"
              :key="q.id"
              class="q-question q-question--secondary"
            >
              <QuestionRenderer
                :question="q"
                :value="draft.answers.value[q.id]?.value ?? null"
                :origin="draft.answers.value[q.id]?.origin ?? 'user'"
                @update="(v) => onAnswerUpdate(q.id, v)"
              />
            </div>
          </TransitionGroup>
        </section>

        <section
          v-if="supplementQuestions.length > 0 || (reflectionConfig && reflectionConfig.enabled)"
          class="q-section q-section--supplement"
        >
          <h3 class="q-section-title">补充与复盘</h3>
          <TransitionGroup
            v-if="supplementQuestions.length > 0"
            name="q-expand"
            tag="div"
            class="q-section-questions"
          >
            <div
              v-for="q in supplementQuestions"
              :key="q.id"
              class="q-question q-question--supplement"
            >
              <QuestionRenderer
                :question="q"
                :value="draft.answers.value[q.id]?.value ?? null"
                :origin="draft.answers.value[q.id]?.origin ?? 'user'"
                @update="(v) => onAnswerUpdate(q.id, v)"
              />
            </div>
          </TransitionGroup>

          <div v-if="reflectionConfig && reflectionConfig.enabled" class="q-reflection-block">
            <h4 class="q-reflection-label">{{ reflectionConfig.label }}</h4>
            <div class="q-reflection-tips">
              <button
                v-for="tip in REFLECTION_TIPS"
                :key="tip"
                type="button"
                class="q-tip-chip"
                @click="appendReflectionTip(tip)"
              >
                {{ tip }}
              </button>
            </div>
            <div class="q-reflection">
              <NInput
                type="textarea"
                :value="reflectionText"
                :placeholder="reflectionConfig.placeholder"
                :maxlength="reflectionConfig.maxLength"
                :autosize="{ minRows: 3, maxRows: 10 }"
                @update:value="setReflectionText"
              />
              <span class="q-reflection-count tabular-nums">
                {{ reflectionText.length }} / {{ reflectionConfig.maxLength }}
              </span>
            </div>
          </div>
        </section>
      </fieldset>

      <!-- 吸底保存栏 -->
      <div class="q-save-bar">
        <div v-if="saveError" class="q-error-inline" role="alert">{{ saveError }}</div>
        <div class="flex items-center justify-between">
          <span class="text-xs text-text-3">
            {{ saving ? '正在保存…' : 'Ctrl+Enter 快速保存' }}
          </span>
          <div class="flex items-center gap-2">
            <span v-if="mode === 'makeup'" class="q-badge q-badge--makeup">补卡</span>
            <NButton
              ref="saveBtnEl"
              type="primary"
              :loading="saving"
              :disabled="readonly || isLoading"
              @click="submit"
            >
              保存
            </NButton>
          </div>
        </div>
      </div>
    </template>

    <!-- 保存成功弹窗（单实例：再次保存更新内容并重新打开，不叠加） -->
    <SaveResultModal
      v-model:show="showResult"
      :result="saveResult"
      :habits="habitsStore.items"
      @open-day="(date) => emit('open-day', date)"
      @closed="focusSave"
    />
  </section>
</template>

<style scoped>
/* ---------- 徽标 ---------- */
.q-badge {
  font-size: 11px;
  line-height: 1.6;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
  color: var(--text-3);
}

.q-badge--makeup {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 10%, transparent);
}

/* ---------- 提示横幅 / 错误 ---------- */
.q-banner-info {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--info) 40%, transparent);
  background: color-mix(in srgb, var(--info) 10%, transparent);
  color: var(--info);
  font-size: 12px;
}

.q-error-inline {
  margin-bottom: 8px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--error) 40%, transparent);
  background: color-mix(in srgb, var(--error) 10%, transparent);
  color: var(--error);
  font-size: 12px;
}

/* ---------- 问卷主体 ---------- */
.q-fieldset {
  margin: 0;
  padding: var(--space-card);
  border: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-section);
  min-width: 0;
}

.q-fieldset:disabled .q-question,
.q-fieldset:disabled .q-section-title,
.q-fieldset:disabled .q-reflection {
  opacity: 0.55;
}

.q-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-gap-sm);
}

.q-section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.q-section-desc {
  font-size: 12px;
  color: var(--text-3);
  margin-top: -2px;
}

.q-section-questions {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.q-question {
  padding: 10px 4px;
  border: none;
  border-bottom: 1px solid var(--border-1);
  border-radius: 0;
  background: transparent;
}

.q-question:last-child {
  border-bottom: none;
}

.q-question--secondary {
  opacity: 0.92;
}

.q-question--supplement {
  padding-top: 8px;
  padding-bottom: 8px;
}

.q-fold-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 10px;
  border: 1px dashed var(--border-1);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  font-family: var(--font-sans);
  cursor: pointer;
}

.q-fold-toggle:hover {
  color: var(--text-1);
  border-color: var(--border-2);
}

/* showIf 子题展开动画 */
.q-expand-enter-active,
.q-expand-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.q-expand-enter-from,
.q-expand-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---------- 复盘 ---------- */
.q-reflection-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
}

.q-reflection-label {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.q-reflection-tips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.q-tip-chip {
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
  background: var(--surface-2);
  color: var(--text-3);
  font-size: 12px;
  font-family: var(--font-sans);
  cursor: pointer;
}

.q-tip-chip:hover {
  color: var(--text-1);
  border-color: var(--border-2);
}

.q-reflection {
  position: relative;
  display: flex;
  flex-direction: column;
}

.q-reflection-count {
  position: absolute;
  right: 8px;
  bottom: 6px;
  font-size: 11px;
  color: var(--text-3);
  pointer-events: none;
}

/* ---------- 吸底保存栏 ---------- */
.q-save-bar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  margin-top: var(--space-gap-sm);
  padding: 12px var(--space-card);
  border-top: 1px solid var(--border-1);
  border-bottom-left-radius: inherit;
  border-bottom-right-radius: inherit;
  background: var(--surface-1);
}
</style>

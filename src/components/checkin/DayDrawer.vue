<script setup lang="ts">
/**
 * 日记忆卡抽屉（任务一）：从打卡墙格点打开的单日记忆视图。
 *
 * - 头部：日期/星期、关键日/休假/补卡徽标、保存次数与最后保存时间；
 * - 得分：总分环 + 各习惯得分条（未记录≠0，弱化显示）+ 扣分构成；
 * - 答案回看：用 api.getDay 返回的当时表单快照 + log.answers 逐题展示，
 *   快照中已不在当前表单的题目照常显示；未回答「未记录」、default 答案「默认」、
 *   无 habitId「仅记录」；
 * - 复盘文本原样展示（保留换行，不渲染 HTML）；系统反馈有则展示；
 * - 操作：休假开关（调用 api.setVacation）、最近 7 天内提供「编辑 / 补卡」
 *   （复用 CheckinPanel 传入 date，保存行为与首页一致）；未记录日期提供补卡入口；
 * - Esc 关闭、加载/错误/内容三态齐全。
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { NButton, NDrawer, NDrawerContent, NSwitch, useMessage } from 'naive-ui'
import { ArrowLeft, PencilLine } from 'lucide-vue-next'
import { api } from '@/api'
import type { Answer, CheckinForm, DailyLog, DailyScore, Question } from '@/api'
import { useCheckinStore } from '@/stores/checkin'
import { useHabitsStore } from '@/stores/habits'
import { getWeekday, todayStr } from '@/lib/date'
import { isMakeupAllowed } from '@/lib/checkinWindow'
import { toErrorMessage } from '@/lib/error'
import { resolveIcon } from '@/lib/lucideMap'
import ErrorBlock from '@/components/common/ErrorBlock.vue'
import ScoreRing from './ScoreRing.vue'
import CheckinPanel from './CheckinPanel.vue'

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

const props = defineProps<{ date: string | null }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const message = useMessage()
const habitsStore = useHabitsStore()
const checkin = useCheckinStore()

interface DayData {
  log: DailyLog | null
  score: DailyScore | null
  feedback?: string
  form: CheckinForm | null
}

const data = ref<DayData | null>(null)

/** 窄屏（如 390px）下抽屉不超出视口 */
const drawerWidth = computed(() =>
  typeof window === 'undefined' ? 480 : Math.min(480, window.innerWidth),
)
const isLoading = ref(false)
const error = ref<string | null>(null)
const editing = ref(false)
const vacationBusy = ref(false)

const open = computed(() => props.date !== null)
/** 补卡窗口：含今天在内的最近 7 天 */
const canEdit = computed(() => props.date !== null && isMakeupAllowed(props.date))
const isToday = computed(() => props.date === todayStr())

/* ---------- 数据加载 ---------- */

async function load(date: string): Promise<void> {
  isLoading.value = true
  error.value = null
  try {
    data.value = await api.getDay(date)
  } catch (e) {
    error.value = toErrorMessage(e)
  } finally {
    isLoading.value = false
  }
}

watch(
  () => props.date,
  (date) => {
    editing.value = false
    if (date) void load(date)
    else data.value = null
  },
  { immediate: true },
)

// 编辑模式下保存成功 → 抽屉数据同步刷新（墙由 lastSaved 事件自行同步）
watch(
  () => checkin.lastSaved,
  (event) => {
    if (event && props.date && event.date === props.date) void load(props.date)
  },
)

/* ---------- 操作 ---------- */

async function toggleVacation(value: boolean): Promise<void> {
  if (!props.date || vacationBusy.value) return
  vacationBusy.value = true
  try {
    await api.setVacation(props.date, value)
    await load(props.date)
    emit('changed')
  } catch (e) {
    message.error(toErrorMessage(e))
  } finally {
    vacationBusy.value = false
  }
}

function startEdit(): void {
  editing.value = true
}

/* ---------- 展示辅助 ---------- */

const isVacation = computed(() => data.value?.log?.isVacation ?? false)

const titleText = computed(() => {
  if (!props.date) return ''
  const d = dayjs(props.date)
  return `${d.format('YYYY年M月D日')} ${WEEKDAY_NAMES[getWeekday(props.date) - 1]}`
})

const saveInfo = computed(() => {
  const log = data.value?.log
  if (!log) return null
  return `共保存 ${log.saveCount} 次 · 最后 ${dayjs(log.lastSavedAt).format('MM-DD HH:mm')}`
})

const habitBars = computed(() => {
  const score = data.value?.score
  if (!score) return []
  return habitsStore.items
    .filter((h) => h.enabled)
    .map((h) => ({ habit: h, value: score.byHabit[h.id] ?? null }))
})

const deductions = computed(() =>
  (data.value?.score?.deductions ?? []).map((d) => ({
    ...d,
    habitName: habitsStore.items.find((h) => h.id === d.habitId)?.name ?? d.habitId,
  })),
)

const answerRows = computed(() => {
  const form = data.value?.form
  if (!form) return []
  const answers = data.value?.log?.answers ?? {}
  return form.sections.flatMap((s) =>
    s.questions.map((q) => ({ question: q, answer: answers[q.id] })),
  )
})

const formMissing = computed(() => data.value?.log !== null && data.value?.form === null)

/** 未回答 → null（展示「未记录」弱化样式） */
function answerText(question: Question, answer: Answer | undefined): string | null {
  const value = answer?.value ?? null
  if (value === null) return null
  switch (question.kind) {
    case 'single_choice':
      return question.options.find((o) => o.value === value)?.label ?? String(value)
    case 'multi_choice':
      if (!Array.isArray(value)) return String(value)
      return value
        .map((v) => question.options.find((o) => o.value === v)?.label ?? v)
        .join('、')
    case 'number':
      return `${value}${question.unit ? ` ${question.unit}` : ''}`
    case 'text':
      return typeof value === 'string' ? value : String(value)
    case 'unsupported':
      return '该题型暂不支持展示'
  }
}

function barPct(value: number | null): number {
  if (value === null) return 0
  return Math.min(100, Math.round(value))
}

/* ---------- Esc 关闭 ---------- */

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.date !== null) emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  void habitsStore.load()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <NDrawer :show="open" :width="drawerWidth" placement="right" @update:show="(v) => !v && emit('close')">
    <NDrawerContent :closable="true" @close="emit('close')">
      <!-- 三态：骨架 / 错误 / 内容 -->
      <div v-if="isLoading" class="flex flex-col gap-3 p-4" aria-busy="true">
        <div class="skeleton-pulse h-7 w-48" aria-hidden="true" />
        <div class="skeleton-pulse h-4 w-full" aria-hidden="true" />
        <div class="skeleton-pulse h-20 w-full" aria-hidden="true" />
        <div class="skeleton-pulse h-4 w-3/4" aria-hidden="true" />
        <div class="skeleton-pulse h-4 w-5/6" aria-hidden="true" />
      </div>

      <div v-else-if="error" class="p-4">
        <ErrorBlock :error="error" @retry="date && load(date)" />
      </div>

      <!-- 编辑模式：复用 CheckinPanel（保存行为与首页完全一致） -->
      <div v-else-if="editing && date" class="flex flex-col gap-3 p-4">
        <NButton quaternary size="small" class="self-start" @click="editing = false">
          <template #icon><ArrowLeft :size="14" /></template>
          返回日记忆卡
        </NButton>
        <CheckinPanel :date="date" embedded />
      </div>

      <template v-else-if="date && data">
        <!-- 头部 -->
        <header class="dd-header">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-lg font-semibold text-text-1">{{ titleText }}</h2>
            <span v-if="data.score?.isKeyDay" class="dd-badge dd-badge--key">关键日</span>
            <span v-if="isVacation" class="dd-badge">休假</span>
            <span v-if="data.log?.source === 'makeup'" class="dd-badge dd-badge--makeup">补卡</span>
          </div>
          <p v-if="saveInfo" class="mt-1 text-xs text-text-3 tabular-nums">{{ saveInfo }}</p>
        </header>

        <!-- 未记录空状态 -->
        <div v-if="!data.log" class="dd-empty">
          <p class="text-sm text-text-2">{{ isToday ? '今天还没有记录' : '这一天没有记录' }}</p>
          <NButton v-if="canEdit" type="primary" size="small" @click="startEdit">
            {{ isToday ? '去打卡' : '补卡' }}
          </NButton>
        </div>

        <template v-else>
          <!-- 得分 -->
          <section class="dd-section">
            <div class="dd-score-row">
              <ScoreRing :score="data.score?.total ?? null" :size="72" />
              <div class="flex min-w-0 flex-1 flex-col gap-2">
                <div
                  v-for="row in habitBars"
                  :key="row.habit.id"
                  class="dd-habit-row"
                  :title="`${row.habit.name}：${row.value ?? '未记录'}`"
                >
                  <span class="dd-habit-name">
                    <component :is="resolveIcon(row.habit.icon)" class="dd-habit-icon" :size="14" />
                    {{ row.habit.name }}
                  </span>
                  <span class="dd-habit-track">
                    <span
                      class="dd-habit-fill"
                      :style="{ width: `${barPct(row.value)}%` }"
                      :class="{ 'is-empty': row.value === null }"
                    />
                  </span>
                  <span class="dd-habit-value tabular-nums" :class="{ 'is-empty': row.value === null }">
                    {{ row.value ?? '未记录' }}
                  </span>
                </div>
              </div>
            </div>
            <p v-if="!data.score" class="text-xs text-text-3">评分尚未接入，当前仅展示打卡记录。</p>
            <ul v-if="deductions.length > 0" class="dd-deductions">
              <li v-for="d in deductions" :key="`${d.habitId}-${d.reason}`" class="text-xs text-text-2">
                <span class="text-warning tabular-nums">{{ d.habitName }} -{{ d.points }}</span>
                ：{{ d.reason }}
              </li>
            </ul>
          </section>

          <!-- 答案回看（当时表单快照；快照中已不在当前表单的题目照常显示） -->
          <section class="dd-section">
            <h3 class="dd-section-title">答案回看</h3>
            <p v-if="formMissing" class="text-xs text-text-3">当时的题目表单已不可用</p>
            <ul v-else class="dd-answers">
              <li v-for="row in answerRows" :key="row.question.id" class="dd-answer-row">
                <span class="dd-answer-q">
                  <component
                    :is="resolveIcon(row.question.icon)"
                    v-if="row.question.icon"
                    class="dd-habit-icon"
                    :size="14"
                  />
                  {{ row.question.prompt }}
                  <span v-if="row.answer?.origin === 'default'" class="dd-badge">默认</span>
                  <span v-if="!row.question.habitId && row.question.kind !== 'unsupported'" class="dd-badge">仅记录</span>
                </span>
                <span
                  class="dd-answer-a"
                  :class="{ 'is-empty': answerText(row.question, row.answer) === null }"
                >
                  {{ answerText(row.question, row.answer) ?? '未记录' }}
                </span>
              </li>
            </ul>
          </section>

          <!-- 复盘：原样展示，保留换行，不渲染 HTML -->
          <section v-if="data.log.reflection" class="dd-section">
            <h3 class="dd-section-title">当日复盘</h3>
            <p class="dd-reflection">{{ data.log.reflection }}</p>
          </section>

          <!-- 系统当时的反馈 -->
          <section v-if="data.feedback" class="dd-section">
            <h3 class="dd-section-title">系统当时的反馈</h3>
            <p class="dd-feedback">{{ data.feedback }}</p>
          </section>
        </template>
      </template>

      <!-- 操作区（编辑模式下隐藏，避免与面板保存栏冲突） -->
      <template #footer>
        <div
          v-if="!editing && !isLoading && !error && date"
          class="dd-footer"
        >
          <div class="flex items-center gap-2">
            <NSwitch
              :value="isVacation"
              :loading="vacationBusy"
              size="small"
              aria-label="标记为休假"
              @update:value="toggleVacation"
            />
            <span class="text-xs text-text-2">休假</span>
            <span class="text-xs text-text-3">（休假不计入断档）</span>
          </div>
          <NButton v-if="canEdit" type="primary" size="small" @click="startEdit">
            <template #icon><PencilLine :size="14" /></template>
            {{ data?.log ? '编辑' : isToday ? '去打卡' : '补卡' }}
          </NButton>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.dd-header {
  padding: 4px 0 12px;
  border-bottom: 1px solid var(--border-1);
}

.dd-badge {
  font-size: 11px;
  line-height: 1.6;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
  color: var(--text-3);
}

.dd-badge--key {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 10%, transparent);
}

.dd-badge--makeup {
  color: var(--info);
  border-color: color-mix(in srgb, var(--info) 45%, transparent);
  background: color-mix(in srgb, var(--info) 10%, transparent);
}

.dd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px 0;
}

.dd-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 0;
  border-bottom: 1px solid var(--border-1);
}

.dd-section:last-child {
  border-bottom: none;
}

.dd-section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.dd-score-row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.dd-habit-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.dd-habit-name {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 84px;
  flex: none;
  font-size: 12px;
  color: var(--text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dd-habit-icon {
  color: var(--text-3);
  flex: none;
}

.dd-habit-track {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--surface-3);
  overflow: hidden;
}

.dd-habit-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--brand);
  transition: width 0.3s ease;
}

.dd-habit-fill.is-empty {
  background: transparent;
}

.dd-habit-value {
  width: 44px;
  flex: none;
  text-align: right;
  font-size: 12px;
  color: var(--text-1);
}

.dd-habit-value.is-empty {
  color: var(--text-3);
  font-size: 11px;
}

.dd-deductions {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.dd-answers {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dd-answer-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.dd-answer-q {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--text-2);
}

.dd-answer-a {
  font-size: 14px;
  color: var(--text-1);
  word-break: break-word;
}

.dd-answer-a.is-empty {
  font-size: 12px;
  color: var(--text-3);
}

.dd-reflection,
.dd-feedback {
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-1);
  white-space: pre-wrap;
  word-break: break-word;
}

.dd-feedback {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--info) 35%, transparent);
  background: color-mix(in srgb, var(--info) 8%, transparent);
  color: var(--text-2);
}

.dd-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>

<script setup lang="ts">
/**
 * 目标卡：区分累积型 / 上限型视觉；状态强标签；大号数字；人话解读；趋势对比。
 * 进度与状态来自 GoalProgress；文案映射见 utils/goalPresentation。
 */
import { computed, ref } from 'vue'
import { NButton } from 'naive-ui'
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Minus,
  PencilLine,
  ShieldBan,
  Sparkles,
  Target,
} from 'lucide-vue-next'
import type { Goal, GoalProgress, HabitDef } from '@/api'
import { resolveIcon } from '@/lib/lucideMap'
import { todayStr } from '@/lib/date'
import {
  buildGoalHint,
  expectedTickPct,
  goalVisualKind,
  progressFillPct,
  resolveGoalBadge,
  resolveTrend,
  trendLabel,
} from '@/utils/goalPresentation'

const props = defineProps<{
  goal: Goal
  progress: GoalProgress
  habits: HabitDef[]
}>()

const emit = defineEmits<{ edit: [goal: Goal] }>()

const currentMonth = todayStr().slice(0, 7)

const habit = computed(() => props.habits.find((h) => h.id === props.goal.habitId))
const habitIcon = computed(() => resolveIcon(habit.value?.icon) ?? Target)

const kind = computed(() => goalVisualKind(props.goal))
const badge = computed(() => resolveGoalBadge(props.goal, props.progress))
const fillPct = computed(() => progressFillPct(props.goal, props.progress))
const tickPct = computed(() => expectedTickPct(props.progress))
const hint = computed(() => buildGoalHint(props.goal, props.progress))
const trend = computed(() => resolveTrend(props.goal, props.progress))
const trendText = computed(() => trendLabel(trend.value, props.goal.period))

const isAttention = computed(() => badge.value.kind === 'danger' || badge.value.kind === 'warn')
const isDone = computed(() => badge.value.kind === 'done')

/** 目标拆解面板：当前为占位，后续承接手动/AI 拆解 */
const breakdownOpen = ref(false)

const monthly = computed(() => props.progress.monthly ?? [])

const breakdownHint = computed(() => {
  if (props.goal.period === 'year') return '可拆成月度子目标，再落到每周行动'
  if (props.goal.period === 'month') return '可拆成本周可执行的打卡动作'
  return '可拆成每日检查点，或关联打卡题目'
})

function monthFill(current: number, target: number): number {
  if (!target) return 0
  return Math.min(100, Math.round((current / target) * 100))
}

function monthLabel(period: string): string {
  return `${Number(period.slice(5))}月`
}
</script>

<template>
  <article
    class="goal-card"
    :class="{
      'goal-card--limit': kind === 'limit',
      'goal-card--accumulate': kind === 'accumulate',
      'goal-card--attention': isAttention,
      'goal-card--danger': badge.kind === 'danger',
      'goal-card--done': isDone,
    }"
  >
    <header class="goal-head">
      <span class="goal-icon" :class="{ 'goal-icon--limit': kind === 'limit' }">
        <component
          :is="kind === 'limit' ? ShieldBan : habitIcon"
          :size="16"
          aria-hidden="true"
        />
      </span>
      <div class="goal-titles">
        <h3 class="goal-title">{{ goal.title }}</h3>
        <span class="goal-type">{{ kind === 'limit' ? '上限约束' : '累积目标' }}</span>
      </div>
      <span
        class="goal-status"
        :style="{
          color: badge.color,
          borderColor: `color-mix(in srgb, ${badge.color} 45%, transparent)`,
          background: `color-mix(in srgb, ${badge.color} 12%, transparent)`,
        }"
      >
        <Check v-if="isDone" :size="12" aria-hidden="true" />
        {{ badge.label }}
      </span>
      <NButton quaternary circle size="tiny" aria-label="编辑目标" @click="emit('edit', goal)">
        <template #icon><PencilLine :size="14" /></template>
      </NButton>
    </header>

    <div class="goal-main">
      <p class="goal-current tabular-nums">
        <span class="goal-current-num" :class="{ 'is-danger': badge.kind === 'danger' }">
          {{ progress.current }}
        </span>
        <span class="goal-current-total"> / {{ progress.target }}</span>
      </p>
      <div v-if="trend !== 'none'" class="goal-trend" :class="`goal-trend--${trend}`">
        <ArrowUpRight v-if="trend === 'up'" :size="14" aria-hidden="true" />
        <ArrowDownRight v-else-if="trend === 'down'" :size="14" aria-hidden="true" />
        <Minus v-else :size="14" aria-hidden="true" />
        <span>{{ trendText }}</span>
      </div>
    </div>

    <div class="goal-bar-wrap">
      <div class="goal-bar" :class="{ 'goal-bar--limit': kind === 'limit' }">
        <div
          class="goal-bar-fill"
          :style="{
            width: `${Math.min(fillPct, 100)}%`,
            background: badge.color,
          }"
        />
        <div
          v-if="kind === 'accumulate'"
          class="goal-bar-tick"
          :style="{ left: `${tickPct}%` }"
          :title="`按时间进度应到 ${progress.expected}`"
          aria-hidden="true"
        />
        <div
          v-if="kind === 'limit'"
          class="goal-bar-limit-mark"
          :class="{ 'is-broken': fillPct > 100 }"
          title="上限阈值"
          aria-hidden="true"
        />
      </div>
      <span v-if="kind === 'limit' && fillPct > 100" class="goal-over-note">已越过上限线</span>
    </div>

    <p class="goal-hint">{{ hint }}</p>

    <div v-if="monthly.length > 0" class="goal-monthly" aria-label="月度进度">
      <div
        v-for="m in monthly"
        :key="m.period"
        class="goal-month"
        :class="{ 'is-future': m.period > currentMonth }"
        :title="`${m.period}：当前 ${m.current} / 目标 ${m.target}`"
      >
        <span class="goal-month-label">{{ monthLabel(m.period) }}</span>
        <span class="goal-month-bar">
          <span
            class="goal-month-fill"
            :style="{ height: `${monthFill(m.current, m.target)}%` }"
          />
        </span>
      </div>
    </div>

    <!-- 目标拆解：预留手动 / AI 拆解入口 -->
    <div class="goal-breakdown">
      <button
        type="button"
        class="breakdown-toggle"
        :aria-expanded="breakdownOpen"
        @click="breakdownOpen = !breakdownOpen"
      >
        <GitBranch :size="14" aria-hidden="true" />
        <span>目标拆解</span>
        <span class="breakdown-toggle-hint">预留</span>
        <component
          :is="breakdownOpen ? ChevronUp : ChevronDown"
          class="breakdown-chevron"
          :size="16"
          aria-hidden="true"
        />
      </button>
      <div v-if="breakdownOpen" class="breakdown-panel">
        <p class="breakdown-empty">
          暂无拆解项。{{ breakdownHint }}
        </p>
        <div class="breakdown-actions">
          <NButton size="tiny" disabled title="后续开放">
            手动添加子目标
          </NButton>
          <NButton size="tiny" quaternary disabled title="后续开放">
            <template #icon><Sparkles :size="12" /></template>
            让 AI 拆解
          </NButton>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.goal-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;
}

.goal-card--limit {
  border-color: color-mix(in srgb, var(--warning) 25%, var(--border-1));
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--warning) 6%, var(--surface-1)),
      var(--surface-1) 42%
    );
}

.goal-card--accumulate {
  border-color: color-mix(in srgb, var(--brand) 18%, var(--border-1));
}

.goal-card--attention {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px color-mix(in srgb, var(--error) 12%, transparent);
}

.goal-card--danger {
  border-color: color-mix(in srgb, var(--error) 45%, var(--border-1));
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--error) 10%, var(--surface-1)),
      var(--surface-1) 48%
    );
}

.goal-card--done {
  border-color: color-mix(in srgb, var(--success) 35%, var(--border-1));
}

.goal-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.goal-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--brand);
}

.goal-icon--limit {
  color: var(--warning);
  background: color-mix(in srgb, var(--warning) 12%, var(--surface-2));
}

.goal-titles {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.goal-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-1);
}

.goal-type {
  font-size: 11px;
  color: var(--text-3);
}

.goal-status {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  line-height: 1.6;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-weight: 600;
}

.goal-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.goal-current {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
}

.goal-current-num {
  font-size: clamp(1.75rem, 3vw, 2.1rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text-1);
  line-height: 1;
}

.goal-current-num.is-danger {
  color: var(--error);
}

.goal-current-total {
  font-size: 14px;
  color: var(--text-3);
}

.goal-trend {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--text-3);
}

.goal-trend--up {
  color: var(--success);
}

.goal-trend--down {
  color: var(--error);
}

.goal-bar-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.goal-bar {
  position: relative;
  height: 10px;
  border-radius: 5px;
  background: var(--surface-3);
  overflow: visible;
}

.goal-bar--limit {
  background: color-mix(in srgb, var(--surface-3) 80%, var(--warning) 8%);
}

.goal-bar-fill {
  display: block;
  height: 100%;
  border-radius: 5px;
  transition: width 0.3s ease;
}

.goal-bar-tick {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  border-radius: 1px;
  background: var(--text-2);
  opacity: 0.85;
}

.goal-bar-limit-mark {
  position: absolute;
  right: 0;
  top: -4px;
  bottom: -4px;
  width: 2px;
  background: var(--warning);
  opacity: 0.85;
}

.goal-bar-limit-mark.is-broken {
  background: var(--error);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--error) 25%, transparent);
}

.goal-over-note {
  font-size: 11px;
  color: var(--error);
}

.goal-hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-2);
}

.goal-monthly {
  display: flex;
  align-items: stretch;
  gap: 4px;
  margin-top: 2px;
}

.goal-month {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  flex: 1;
  min-width: 0;
}

.goal-month.is-future {
  opacity: 0.35;
}

.goal-month-label {
  font-size: 10px;
  color: var(--text-3);
}

.goal-month-bar {
  width: 100%;
  height: 28px;
  border-radius: 3px;
  background: var(--surface-3);
  overflow: hidden;
  display: flex;
  align-items: flex-end;
}

.goal-month-fill {
  display: block;
  width: 100%;
  border-radius: 3px 3px 0 0;
  background: var(--brand);
  min-height: 0;
}

.goal-breakdown {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 2px;
  border-top: 1px dashed var(--border-1);
  padding-top: 10px;
}

.breakdown-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 13px;
  font-family: var(--font-sans);
  cursor: pointer;
}

.breakdown-toggle:hover {
  color: var(--text-1);
  border-color: var(--border-2);
}

.breakdown-toggle-hint {
  font-size: 11px;
  color: var(--text-3);
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
}

.breakdown-chevron {
  margin-left: auto;
}

.breakdown-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--surface-2) 70%, transparent);
  border: 1px dashed var(--border-1);
}

.breakdown-empty {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-3);
}

.breakdown-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>

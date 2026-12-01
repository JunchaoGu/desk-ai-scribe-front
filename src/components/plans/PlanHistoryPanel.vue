<script setup lang="ts">
/**
 * 右侧历史便签列表：纯列表，不做折叠/展开。
 * 点击某一天由父页面把当天便签加载到左侧查看。
 */
import dayjs from 'dayjs'
import { History } from 'lucide-vue-next'
import type { DailyPlan } from '@/api'
import ErrorBlock from '@/components/common/ErrorBlock.vue'

defineProps<{
  /** 已排除今天的便签，按日期倒序 */
  plans: DailyPlan[]
  /** 当前左侧正在查看的历史日期；今天为空 */
  selectedDate: string | null
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{ select: [plan: DailyPlan]; retry: [] }>()

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

function dateLabel(date: string): string {
  return dayjs(date).format('M月D日')
}

function weekdayLabel(date: string): string {
  return WEEKDAYS[dayjs(date).day()]
}

/** 摘要取随手记的第一行非空内容 */
function preview(note: string): string {
  return note
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line !== '') ?? ''
}
</script>

<template>
  <aside class="history-panel" aria-label="历史便签">
    <header class="history-head">
      <History :size="16" class="history-icon" aria-hidden="true" />
      <h2 class="history-title">历史便签</h2>
      <span v-if="plans.length > 0" class="history-count tabular-nums">{{ plans.length }}</span>
    </header>

    <div class="history-body">
      <div v-if="loading && plans.length === 0" class="history-skeleton" aria-busy="true">
        <div v-for="i in 3" :key="i" class="skeleton-pulse h-12" aria-hidden="true" />
      </div>

      <div v-else-if="error !== null" class="history-error">
        <ErrorBlock :error="error" title="历史便签加载失败" @retry="emit('retry')" />
      </div>

      <p v-else-if="plans.length === 0" class="history-empty">
        还没有历史便签。今天保存的便签，明天会收进这里。
      </p>

      <template v-else>
        <button
          v-for="item in plans"
          :key="item.date"
          type="button"
          class="history-item"
          :class="{ 'is-active': item.date === selectedDate }"
          :aria-pressed="item.date === selectedDate"
          @click="emit('select', item)"
        >
          <span class="history-date-block">
            <span class="history-date">{{ dateLabel(item.date) }}</span>
            <span class="history-weekday">{{ weekdayLabel(item.date) }}</span>
          </span>
          <span class="history-preview" :class="{ 'is-empty': preview(item.note) === '' }">
            {{ preview(item.note) || '空白便签' }}
          </span>
        </button>
      </template>
    </div>

    <footer v-if="plans.length > 0" class="history-foot">点击便签查看原文</footer>
  </aside>
</template>

<style scoped>
.history-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-lg);
  background: var(--surface-1);
}

.history-head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 14px;
  border-bottom: 1px solid var(--border-1);
}

.history-icon {
  flex: none;
  color: var(--text-2);
}

.history-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
}

.history-count {
  margin-left: auto;
  padding: 0 6px;
  border-radius: var(--radius-full);
  background: var(--surface-2);
  color: var(--text-3);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}

.history-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.history-skeleton {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
}

.history-error {
  padding: 12px 14px;
}

.history-empty {
  margin: 0;
  padding: 16px 14px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-3);
}

.history-item {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 14px;
  border: 0;
  border-bottom: 1px solid var(--border-1);
  background: transparent;
  color: inherit;
  font-family: var(--font-sans);
  text-align: left;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    box-shadow 0.15s ease;
}

.history-item:last-child {
  border-bottom: 0;
}

.history-item:hover {
  background: var(--surface-2);
}

.history-item.is-active {
  background: color-mix(in srgb, var(--brand) 10%, var(--surface-1));
  box-shadow: inset 2px 0 0 var(--brand);
}

.history-date-block {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 1px;
  min-width: 58px;
}

.history-date {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
}

.history-item.is-active .history-date {
  color: var(--brand);
}

.history-weekday {
  font-size: 10px;
  line-height: 1.2;
  color: var(--text-3);
}

.history-preview {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  color: var(--text-2);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-preview.is-empty {
  color: var(--text-3);
}

.history-foot {
  flex: none;
  padding: 10px 14px;
  border-top: 1px solid var(--border-1);
  font-size: 11px;
  color: var(--text-3);
}

@media (max-width: 900px) {
  .history-panel {
    height: auto;
  }

  .history-body {
    max-height: 360px;
  }
}
</style>

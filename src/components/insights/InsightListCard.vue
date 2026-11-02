<script setup lang="ts">
/**
 * 洞察列表：文案 + 样本量 n + 可靠度徽标（preliminary 显示「初步迹象」）。
 * 文案与 n 全部来自 api.getReportStats，前端不重新计算。
 */
import { computed } from 'vue'
import type { HabitDef, Reliability, ReportStats } from '@/api'
import ChartCard from './ChartCard.vue'

const props = defineProps<{
  stats: ReportStats | null
  habits: HabitDef[]
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{ retry: [] }>()

const RELIABILITY_META: Record<Reliability, { label: string; color: string }> = {
  preliminary: { label: '初步迹象', color: 'var(--text-3)' },
  moderate: { label: '中等可信', color: 'var(--info)' },
  high: { label: '高度可信', color: 'var(--success)' },
}

const empty = computed(() => (props.stats?.insights ?? []).length === 0)
</script>

<template>
  <ChartCard :loading="loading" :error="error" :empty="empty" title="洞察" @retry="emit('retry')">
    <ul class="insight-list">
      <li v-for="(item, i) in stats?.insights" :key="i" class="insight-item">
        <p class="insight-text">{{ item.text }}</p>
        <div class="insight-meta">
          <span class="insight-n tabular-nums">样本 n = {{ item.n }}</span>
          <span
            class="insight-badge"
            :style="{
              color: RELIABILITY_META[item.reliability].color,
              borderColor: `color-mix(in srgb, ${RELIABILITY_META[item.reliability].color} 45%, transparent)`,
              background: `color-mix(in srgb, ${RELIABILITY_META[item.reliability].color} 10%, transparent)`,
            }"
          >
            {{ RELIABILITY_META[item.reliability].label }}
          </span>
        </div>
      </li>
    </ul>
  </ChartCard>
</template>

<style scoped>
.insight-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.insight-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.insight-text {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-1);
}

.insight-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.insight-n {
  font-size: 11px;
  color: var(--text-3);
}

.insight-badge {
  font-size: 11px;
  line-height: 1.5;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
}
</style>

<script setup lang="ts">
/**
 * 底部 AI 诊断：总起小结 + 优势 / 风险 / 机会三栏。
 * 文案全部来自 ReportStats.diagnosis，前端只做展示映射。
 */
import { computed } from 'vue'
import { AlertTriangle, Lightbulb, Sparkles, TrendingUp } from 'lucide-vue-next'
import type { HabitDef, InsightItem, Reliability, ReportStats } from '@/api'
import ChartCard from './ChartCard.vue'

const props = defineProps<{
  stats: ReportStats | null
  habits: HabitDef[]
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{ retry: [] }>()

const RELIABILITY_META: Record<Reliability, string> = {
  preliminary: '初步迹象',
  moderate: '中等可信',
  high: '高度可信',
}

const diagnosis = computed(() => props.stats?.diagnosis ?? null)

const empty = computed(() => {
  if (!diagnosis.value) return true
  const d = diagnosis.value
  return (
    d.strengths.length === 0 &&
    d.risks.length === 0 &&
    d.opportunities.length === 0 &&
    !d.summary
  )
})

const columns = computed(() => {
  const d = diagnosis.value
  if (!d) return []
  return [
    {
      key: 'strengths',
      title: '优势',
      tone: 'success' as const,
      icon: TrendingUp,
      items: d.strengths,
      emptyText: '暂未识别到稳定优势',
    },
    {
      key: 'risks',
      title: '风险',
      tone: 'danger' as const,
      icon: AlertTriangle,
      items: d.risks,
      emptyText: '暂无显著风险',
    },
    {
      key: 'opportunities',
      title: '机会',
      tone: 'info' as const,
      icon: Lightbulb,
      items: d.opportunities,
      emptyText: '继续积累数据后生成机会点',
    },
  ]
})

function metaOf(item: InsightItem): string {
  return `n=${item.n} · ${RELIABILITY_META[item.reliability]}`
}
</script>

<template>
  <ChartCard
    class="ai-panel"
    :loading="loading"
    :error="error"
    :empty="empty"
    title="AI 详情分析"
    hint="综合诊断 · 仅供参考"
    @retry="emit('retry')"
  >
    <template #extra>
      <span class="ai-badge">
        <Sparkles :size="12" aria-hidden="true" />
        AI
      </span>
    </template>

    <div v-if="diagnosis" class="ai-body">
      <p class="ai-summary">{{ diagnosis.summary }}</p>

      <div class="ai-columns">
        <section
          v-for="col in columns"
          :key="col.key"
          class="ai-col"
          :class="`ai-col--${col.tone}`"
        >
          <header class="ai-col-head">
            <component :is="col.icon" :size="15" aria-hidden="true" />
            <h3>{{ col.title }}</h3>
            <span class="tabular-nums">{{ col.items.length }}</span>
          </header>
          <ul v-if="col.items.length > 0" class="ai-list">
            <li v-for="(item, i) in col.items" :key="i">
              <p>{{ item.text }}</p>
              <span>{{ metaOf(item) }}</span>
            </li>
          </ul>
          <p v-else class="ai-empty">{{ col.emptyText }}</p>
        </section>
      </div>
    </div>
  </ChartCard>
</template>

<style scoped>
.ai-panel {
  border-color: color-mix(in srgb, var(--brand) 32%, var(--border-1));
  background:
    radial-gradient(80% 60% at 100% 0%, color-mix(in srgb, var(--brand) 12%, transparent), transparent 50%),
    var(--surface-1);
}

.ai-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-size: 11px;
  padding: 1px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--brand) 40%, transparent);
  background: color-mix(in srgb, var(--brand) 12%, transparent);
  color: var(--brand);
}

.ai-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ai-summary {
  margin: 0;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in srgb, var(--brand) 25%, var(--border-1));
  background: color-mix(in srgb, var(--brand) 8%, var(--surface-2));
  font-size: 15px;
  font-weight: 600;
  line-height: 1.55;
  color: var(--text-1);
}

.ai-columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}

.ai-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-1);
  background: var(--surface-2);
  min-height: 140px;
}

.ai-col--success {
  border-color: color-mix(in srgb, var(--success) 35%, var(--border-1));
}

.ai-col--danger {
  border-color: color-mix(in srgb, var(--error) 35%, var(--border-1));
}

.ai-col--info {
  border-color: color-mix(in srgb, var(--info) 35%, var(--border-1));
}

.ai-col-head {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-1);
}

.ai-col--success .ai-col-head {
  color: var(--success);
}

.ai-col--danger .ai-col-head {
  color: var(--error);
}

.ai-col--info .ai-col-head {
  color: var(--info);
}

.ai-col-head h3 {
  margin: 0;
  flex: 1;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
}

.ai-col-head span {
  font-size: 12px;
  color: var(--text-3);
}

.ai-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ai-list li {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-1);
}

.ai-list p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-1);
}

.ai-list span {
  font-size: 11px;
  color: var(--text-3);
}

.ai-empty {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
}
</style>

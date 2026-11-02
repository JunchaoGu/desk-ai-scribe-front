<script setup lang="ts">
/**
 * 五维习惯独立折线：随 range 的 monthDaily.byHabit 渲染，不算分。
 * 展示约定：未记录日按 0 连线，呈现连续波动。
 */
import { computed } from 'vue'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import type { HabitDef, ReportStats } from '@/api'
import { chartBaseOption, useChartTheme, withAlpha } from '@/composables/useChartTheme'
import { resolveIcon } from '@/lib/lucideMap'
import { Target } from 'lucide-vue-next'
import ChartCard from './ChartCard.vue'

const props = defineProps<{
  stats: ReportStats | null
  habits: HabitDef[]
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{ retry: [] }>()

const { theme } = useChartTheme()

const enabledHabits = computed(() => props.habits.filter((h) => h.enabled))

const empty = computed(() => {
  const days = props.stats?.monthDaily ?? []
  return days.length === 0 || enabledHabits.value.length === 0
})

function miniOption(habitId: string, color: string): EChartsOption {
  const t = theme.value
  const rows = props.stats?.monthDaily ?? []
  return {
    ...chartBaseOption(t),
    animationDuration: 400,
    grid: { left: 0, right: 4, top: 8, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      show: false,
      data: rows.map((d) => d.date),
      boundaryGap: false,
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      show: false,
      splitLine: { show: false },
    },
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown): string => {
        const list = Array.isArray(params) ? params : [params]
        const p = list[0] as { axisValue?: string; value?: number | null }
        const date = p?.axisValue ?? ''
        const raw = rows.find((d) => d.date === date)
        const missed = raw?.byHabit[habitId] == null
        const tip = missed ? '<br/><span style="opacity:.7">未打卡，按 0 展示</span>' : ''
        return `${date}<br/>${p?.value ?? 0}${tip}`
      },
    },
    series: [
      {
        type: 'line',
        smooth: 0.25,
        symbol: 'none',
        lineStyle: { width: 2, color },
        areaStyle: { color: withAlpha(color, 0.14) },
        data: rows.map((d) => d.byHabit[habitId] ?? 0),
      },
    ],
  } as EChartsOption
}

function latestOf(habitId: string): number | null {
  const rows = props.stats?.monthDaily ?? []
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = rows[i]?.byHabit[habitId]
    if (v !== null && v !== undefined) return v
  }
  return null
}
</script>

<template>
  <ChartCard
    :loading="loading"
    :error="error"
    :empty="empty"
    title="五维趋势"
    hint="早睡 / 运动 / 喝水 / 饮酒 / 学习"
    @retry="emit('retry')"
  >
    <div class="dim-grid">
      <article
        v-for="(habit, index) in enabledHabits"
        :key="habit.id"
        class="dim-card"
        :class="{ 'dim-card--negative': habit.direction === 'negative' }"
      >
        <header class="dim-head">
          <span class="dim-icon">
            <component :is="resolveIcon(habit.icon) ?? Target" :size="14" aria-hidden="true" />
          </span>
          <div class="dim-titles">
            <h3>{{ habit.name }}</h3>
            <p>{{ habit.direction === 'negative' ? '越低越好' : '越高越好' }}</p>
          </div>
          <strong class="dim-latest tabular-nums">{{ latestOf(habit.id) ?? '—' }}</strong>
        </header>
        <VChart
          :option="miniOption(habit.id, theme.series[index % theme.series.length]!)"
          autoresize
          class="dim-chart"
        />
      </article>
    </div>
  </ChartCard>
</template>

<style scoped>
.dim-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}

.dim-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
  background: var(--surface-2);
}

.dim-card--negative {
  border-color: color-mix(in srgb, var(--warning) 30%, var(--border-1));
}

.dim-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dim-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--brand);
  flex: none;
}

.dim-titles {
  flex: 1;
  min-width: 0;
}

.dim-titles h3 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
}

.dim-titles p {
  margin: 0;
  font-size: 11px;
  color: var(--text-3);
}

.dim-latest {
  font-size: 16px;
  color: var(--text-1);
}

.dim-chart {
  width: 100%;
  height: 88px;
}
</style>

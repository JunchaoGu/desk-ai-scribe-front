<script setup lang="ts">
/**
 * 洞察页主视觉：状态总分 / 积极程度 / 不足缺口 三线折线。
 * 数据来自 ReportStats.monthDaily（随 range 变化）。
 * 展示约定：未记录日按 0 连线，呈现连续波动（不改动接口里的 null 语义）。
 */
import { computed } from 'vue'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import type { LineSeriesOption } from 'echarts/charts'
import type { HabitDef, ReportRange, ReportStats } from '@/api'
import { chartBaseOption, useChartTheme, withAlpha } from '@/composables/useChartTheme'
import ChartCard from './ChartCard.vue'

const RANGE_HINT: Record<ReportRange, string> = {
  '7d': '近 7 天',
  '4w': '近 4 周',
  '1m': '近 1 月',
  '12w': '近 12 周',
}

const props = defineProps<{
  stats: ReportStats | null
  habits: HabitDef[]
  loading: boolean
  error: string | null
  range: ReportRange
}>()

const emit = defineEmits<{ retry: [] }>()

const { theme } = useChartTheme()

const days = computed(() => props.stats?.monthDaily ?? [])

/** 有日期窗口即渲染；未记录按 0 连线，不再因全 null 整图留空 */
const empty = computed(() => days.value.length === 0)

const headline = computed(() => {
  const scored = days.value.filter((d) => d.score !== null)
  if (scored.length === 0) return null
  const latest = [...scored].reverse()[0]!
  const first = scored[0]!
  const delta =
    latest.score !== null && first.score !== null
      ? Math.round((latest.score - first.score) * 10) / 10
      : null
  return {
    latest: latest.score,
    positivity: latest.positivity,
    gap: latest.gap,
    delta,
  }
})

const option = computed<EChartsOption>(() => {
  const t = theme.value
  const rows = days.value
  const series: LineSeriesOption[] = [
    {
      name: '当前状态',
      type: 'line',
      smooth: 0.2,
      symbol: 'circle',
      symbolSize: 5,
      lineStyle: { width: 3, color: t.brand },
      itemStyle: { color: t.brand },
      areaStyle: { color: withAlpha(t.brand, 0.12) },
      data: rows.map((d) => d.score ?? 0),
      z: 10,
    },
    {
      name: '积极程度',
      type: 'line',
      smooth: 0.2,
      symbol: 'none',
      lineStyle: { width: 2, color: t.success },
      itemStyle: { color: t.success },
      data: rows.map((d) => d.positivity ?? 0),
    },
    {
      name: '不足缺口',
      type: 'line',
      smooth: 0.2,
      symbol: 'none',
      lineStyle: { width: 2, color: t.error, type: 'dashed' },
      itemStyle: { color: t.error },
      data: rows.map((d) => d.gap ?? 0),
    },
  ]

  return {
    ...chartBaseOption(t),
    animationDuration: 600,
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown): string => {
        const list = (Array.isArray(params) ? params : [params]) as {
          seriesName?: string
          axisValue?: string
          value?: number | null
          marker?: string
        }[]
        const date = list[0]?.axisValue ?? ''
        const raw = rows.find((d) => d.date === date)
        const missed = raw?.score === null
        const rowsHtml = list.map(
          (p) => `${p.marker ?? ''}${p.seriesName ?? ''}：${p.value ?? 0}`,
        )
        const tip = missed ? '<br/><span style="opacity:.7">当天未打卡，按 0 分展示</span>' : ''
        return `${date}<br/>${rowsHtml.join('<br/>')}${tip}`
      },
    },
    legend: {
      top: 0,
      left: 0,
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { color: t.text2, fontSize: 12 },
    },
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: rows.map((d) => d.date),
      axisLine: { lineStyle: { color: t.border1 } },
      axisTick: { show: false },
      axisLabel: {
        color: t.text3,
        hideOverlap: true,
        formatter: (v: string) => v.slice(5),
      },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      splitLine: { lineStyle: { color: t.border1, type: 'dashed' } },
      axisLabel: { color: t.text3 },
    },
    series,
  } as EChartsOption
})
</script>

<template>
  <ChartCard
    class="status-hero"
    :loading="loading"
    :error="error"
    :empty="empty"
    :title="`状态走势 · ${RANGE_HINT[range]}`"
    hint="总分 / 正向习惯均值 / 距满分缺口"
    @retry="emit('retry')"
  >
    <template #extra>
      <div v-if="headline" class="hero-kpis">
        <span class="kpi">
          最新
          <strong class="tabular-nums">{{ headline.latest ?? '—' }}</strong>
        </span>
        <span v-if="headline.delta !== null" class="kpi" :class="headline.delta >= 0 ? 'is-up' : 'is-down'">
          区间变化
          <strong class="tabular-nums">{{ headline.delta >= 0 ? '+' : '' }}{{ headline.delta }}</strong>
        </span>
      </div>
    </template>
    <VChart :option="option" autoresize class="hero-chart" />
  </ChartCard>
</template>

<style scoped>
.status-hero {
  border-color: color-mix(in srgb, var(--brand) 28%, var(--border-1));
  background:
    radial-gradient(90% 70% at 0% 0%, color-mix(in srgb, var(--brand) 14%, transparent), transparent 55%),
    var(--surface-1);
}

.hero-kpis {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-left: auto;
}

.kpi {
  font-size: 12px;
  color: var(--text-3);
}

.kpi strong {
  margin-left: 4px;
  font-size: 14px;
  color: var(--text-1);
}

.kpi.is-up strong {
  color: var(--success);
}

.kpi.is-down strong {
  color: var(--error);
}

.hero-chart {
  width: 100%;
  height: min(340px, 48vw);
  min-height: 260px;
}
</style>

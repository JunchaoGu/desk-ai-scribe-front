<script setup lang="ts">
/**
 * 未来 7 天预测：折线（虚线）+ 置信区间带。
 * 预测段明确标注「估计」（系列名与卡片角标）；区间带由 API 的 lower/upper 直接绘制，
 * 组件不做任何拟合计算。
 */
import { computed } from 'vue'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import type { LineSeriesOption } from 'echarts/charts'
import type { HabitDef, ReportStats } from '@/api'
import { chartBaseOption, useChartTheme, withAlpha } from '@/composables/useChartTheme'
import ChartCard from './ChartCard.vue'

const props = defineProps<{
  stats: ReportStats | null
  habits: HabitDef[]
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{ retry: [] }>()

const { theme } = useChartTheme()

const empty = computed(() => (props.stats?.forecast ?? []).length === 0)

const option = computed<EChartsOption>(() => {
  const t = theme.value
  const rows = props.stats?.forecast ?? []
  const series: LineSeriesOption[] = [
    {
      // 下界（堆叠基准，不可见，不参与图例/tooltip）
      name: '区间下界',
      type: 'line',
      stack: 'band',
      silent: true,
      symbol: 'none',
      lineStyle: { opacity: 0 },
      itemStyle: { opacity: 0 },
      emphasis: { disabled: true },
      tooltip: { show: false },
      data: rows.map((r) => r.lower),
    },
    {
      // 区间宽度（upper - lower 仅为绘制区间带的展示拼接，非业务计算）
      name: '置信区间',
      type: 'line',
      stack: 'band',
      silent: true,
      symbol: 'none',
      lineStyle: { opacity: 0 },
      itemStyle: { opacity: 0 },
      emphasis: { disabled: true },
      areaStyle: { color: withAlpha(t.brand, 0.16) },
      data: rows.map((r) => Math.max(0, r.upper - r.lower)),
    },
    {
      name: '预测均值（估计）',
      type: 'line',
      symbol: 'circle',
      symbolSize: 5,
      lineStyle: { color: t.brand, width: 2, type: 'dashed' },
      itemStyle: { color: t.brand },
      z: 10,
      data: rows.map((r) => r.mean),
    },
  ]
  return {
    ...chartBaseOption(t),
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown): string => {
        const list = Array.isArray(params) ? params : [params]
        const first = list[0] as { dataIndex?: number } | undefined
        const row = first?.dataIndex !== undefined ? rows[first.dataIndex] : undefined
        if (!row) return ''
        return `${row.date}（估计）<br/>均值 ${row.mean} · 区间 ${row.lower} ~ ${row.upper}`
      },
    },
    legend: {
      top: 0,
      left: 0,
      data: ['预测均值（估计）', '置信区间'],
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { color: t.text2, fontSize: 11 },
    },
    grid: { left: 8, right: 8, top: 32, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: rows.map((r) => r.date),
      boundaryGap: false,
      axisLine: { lineStyle: { color: t.border1 } },
      axisTick: { show: false },
      axisLabel: { color: t.text3, formatter: (v: string) => v.slice(5) },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      splitLine: { lineStyle: { color: t.border1 } },
      axisLabel: { color: t.text3 },
    },
    series,
  } as EChartsOption
})
</script>

<template>
  <ChartCard
    class="forecast-hero"
    :loading="loading"
    :error="error"
    :empty="empty"
    title="未来 7 天预测"
    hint="虚线为估计值，阴影为波动区间"
    @retry="emit('retry')"
  >
    <template #extra>
      <span class="forecast-badge">估计</span>
    </template>
    <p v-if="stats?.forecastNote" class="forecast-note">{{ stats.forecastNote }}</p>
    <VChart :option="option" autoresize class="forecast-chart" />
  </ChartCard>
</template>

<style scoped>
.forecast-hero {
  border-color: color-mix(in srgb, var(--warning) 28%, var(--border-1));
}

.forecast-badge {
  margin-left: auto;
  font-size: 11px;
  line-height: 1.6;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 10%, transparent);
  color: var(--warning);
}

.forecast-note {
  margin: 0 0 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--warning) 10%, var(--surface-2));
  border: 1px solid color-mix(in srgb, var(--warning) 28%, transparent);
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-1);
}

.forecast-chart {
  width: 100%;
  height: 280px;
}
</style>

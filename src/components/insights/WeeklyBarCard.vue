<script setup lang="ts">
/**
 * 周均分柱状图（近 4 周）+ 趋势线。
 * 展示约定：整周未记录按 0 展示，趋势线连续起伏。
 */
import { computed } from 'vue'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import type { BarSeriesOption, LineSeriesOption } from 'echarts/charts'
import type { HabitDef, ReportStats } from '@/api'
import { chartBaseOption, useChartTheme } from '@/composables/useChartTheme'
import ChartCard from './ChartCard.vue'

const props = defineProps<{
  stats: ReportStats | null
  habits: HabitDef[]
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{ retry: [] }>()

const { theme } = useChartTheme()

const empty = computed(() => (props.stats?.last4Weeks ?? []).length === 0)

interface TooltipParam {
  seriesName?: string
  axisValue?: string
  value?: number | null
  marker?: string
}

const option = computed<EChartsOption>(() => {
  const t = theme.value
  const weeks = props.stats?.last4Weeks ?? []
  const series: (BarSeriesOption | LineSeriesOption)[] = [
    {
      name: '周均分',
      type: 'bar',
      barMaxWidth: 32,
      itemStyle: { color: t.success, borderRadius: [4, 4, 0, 0] },
      data: weeks.map((w) => w.avg ?? 0),
    },
    {
      name: '趋势',
      type: 'line',
      smooth: true,
      symbol: 'circle',
      symbolSize: 5,
      lineStyle: { color: t.brand, width: 2 },
      itemStyle: { color: t.brand },
      z: 10,
      data: weeks.map((w) => w.avg ?? 0),
    },
  ]
  return {
    ...chartBaseOption(t),
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown): string => {
        const list = (Array.isArray(params) ? params : [params]) as TooltipParam[]
        const week = list[0]?.axisValue ?? ''
        const raw = weeks.find((w) => w.week === week)
        const missed = raw?.avg === null
        const rows = list.map(
          (p) => `${p.marker ?? ''}${p.seriesName ?? ''}：${p.value ?? 0} 分`,
        )
        const tip = missed ? '<br/><span style="opacity:.7">该周未记录，按 0 展示</span>' : ''
        return `${week}<br/>${rows.join('<br/>')}${tip}`
      },
    },
    legend: {
      top: 0,
      left: 0,
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { color: t.text2, fontSize: 11 },
    },
    grid: { left: 8, right: 8, top: 32, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: weeks.map((w) => w.week),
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
  <ChartCard :loading="loading" :error="error" :empty="empty" title="周均分（近4周）" @retry="emit('retry')">
    <VChart :option="option" autoresize class="h-64 w-full" />
  </ChartCard>
</template>

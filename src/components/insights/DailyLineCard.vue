<script setup lang="ts">
/**
 * 每日得分折线（近 7 天）+ 各维度堆叠柱。
 * 展示约定：未记录日按 0 连线，呈现连续波动。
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

interface TooltipParam {
  seriesName?: string
  axisValue?: string
  value?: number | null
  marker?: string
}

const empty = computed(() => {
  const days = props.stats?.last7Days ?? []
  if (days.length === 0) return true
  return days.every((d) => d.total === null && Object.values(d.byHabit).every((v) => v === null))
})

const option = computed<EChartsOption>(() => {
  const t = theme.value
  const days = props.stats?.last7Days ?? []
  const series: (LineSeriesOption | BarSeriesOption)[] = []

  props.habits
    .filter((h) => h.enabled)
    .forEach((h, i) => {
      series.push({
        name: h.name,
        type: 'bar',
        stack: 'dim',
        barMaxWidth: 18,
        itemStyle: { color: t.series[i % t.series.length] },
        data: days.map((d) => d.byHabit[h.id] ?? 0),
      })
    })

  series.unshift({
    name: '总分',
    type: 'line',
    symbol: 'circle',
    symbolSize: 6,
    lineStyle: { color: t.brand, width: 2 },
    itemStyle: { color: t.brand },
    z: 10,
    data: days.map((d) => d.total ?? 0),
  })

  return {
    ...chartBaseOption(t),
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown): string => {
        const list = (Array.isArray(params) ? params : [params]) as TooltipParam[]
        const date = list[0]?.axisValue ?? ''
        const raw = days.find((d) => d.date === date)
        const missed = raw?.total === null
        const tipRows = list.map(
          (p) => `${p.marker ?? ''}${p.seriesName ?? ''}：${p.value ?? 0}`,
        )
        const tip = missed ? '<br/><span style="opacity:.7">当天未打卡，按 0 分展示</span>' : ''
        return `${date}<br/>${tipRows.join('<br/>')}${tip}`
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
      data: days.map((d) => d.date),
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
  <ChartCard :loading="loading" :error="error" :empty="empty" title="每日得分（近7天）" @retry="emit('retry')">
    <VChart :option="option" autoresize class="h-64 w-full" />
  </ChartCard>
</template>

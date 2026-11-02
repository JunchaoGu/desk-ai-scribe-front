<script setup lang="ts">
/**
 * 维度雷达：本周 vs 上月（0-100 维度均值）。
 * current/previous 为 null 的维度（无数据）整项剔除，不当作 0。
 */
import { computed } from 'vue'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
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

/** 仅保留本周与上月都有数据的维度（null ≠ 0） */
const dims = computed(() =>
  (props.stats?.radar ?? []).filter((d) => d.current !== null && d.previous !== null),
)

const empty = computed(() => dims.value.length === 0)

const option = computed<EChartsOption>(() => {
  const t = theme.value
  const names = dims.value.map((d) => d.dimension)
  return {
    ...chartBaseOption(t),
    tooltip: {
      formatter: (params: unknown): string => {
        const p = (Array.isArray(params) ? params[0] : params) as {
          name?: string
          value?: number
          seriesName?: string
          marker?: string
        }
        return `${p.name ?? ''}<br/>${p.marker ?? ''}${p.seriesName ?? ''}：${p.value ?? 0}`
      },
    },
    legend: {
      top: 0,
      left: 0,
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { color: t.text2, fontSize: 11 },
    },
    radar: {
      indicator: names.map((name) => ({ name, max: 100 })),
      radius: '62%',
      splitNumber: 4,
      axisName: { color: t.text2, fontSize: 11 },
      axisLine: { lineStyle: { color: t.border1 } },
      splitLine: { lineStyle: { color: t.border1 } },
      splitArea: { areaStyle: { color: [t.surface2, t.surface1] } },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            name: '本周',
            value: dims.value.map((d) => d.current),
            itemStyle: { color: t.brand },
            lineStyle: { color: t.brand },
            areaStyle: { color: withAlpha(t.brand, 0.15) },
          },
          {
            name: '上月',
            value: dims.value.map((d) => d.previous),
            itemStyle: { color: t.text3 },
            lineStyle: { color: t.text3, type: 'dashed' },
            areaStyle: { color: withAlpha(t.text3, 0.1) },
          },
        ],
      },
    ],
  } as EChartsOption
})
</script>

<template>
  <ChartCard :loading="loading" :error="error" :empty="empty" title="维度对比：本周 vs 上月" @retry="emit('retry')">
    <VChart :option="option" autoresize class="h-64 w-full" />
  </ChartCard>
</template>

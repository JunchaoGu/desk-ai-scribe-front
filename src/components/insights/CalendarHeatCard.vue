<script setup lang="ts">
/**
 * 月度日历热力图（ECharts calendar，仅此处允许使用）+ 月统计小结。
 * 未记录日期不渲染色块（显示空底色）；小结仅做计数与排序（最高/最低），不计算均值。
 */
import { computed } from 'vue'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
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

const DAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const MONTH_LABELS = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
] as const

const empty = computed(() => {
  const days = props.stats?.monthDaily ?? []
  return days.length === 0
})

/** 小结：记录天数 / 缺失天数 / 最高 / 最低（仅计数与排序） */
const summary = computed(() => {
  const days = props.stats?.monthDaily ?? []
  const scored = days.flatMap((d) => (d.score === null ? [] : [{ date: d.date, score: d.score }]))
  const highest = [...scored].sort((a, b) => b.score - a.score)[0]
  const lowest = [...scored].sort((a, b) => a.score - b.score)[0]
  return {
    recorded: scored.length,
    missing: days.length - scored.length,
    highest,
    lowest,
  }
})

const option = computed<EChartsOption>(() => {
  const t = theme.value
  const days = props.stats?.monthDaily ?? []
  const start = days[0]?.date
  const end = days[days.length - 1]?.date
  const data = days.flatMap((d) => (d.score === null ? [] : [[d.date, d.score] as [string, number]]))
  return {
    ...chartBaseOption(t),
    tooltip: {
      formatter: (params: unknown): string => {
        const p = (Array.isArray(params) ? params[0] : params) as { value?: [string, number] }
        const [date, score] = p.value ?? ['', 0]
        return `${date}<br/>总分：${score}`
      },
    },
    visualMap: {
      show: false,
      type: 'continuous',
      min: 0,
      max: 100,
      inRange: { color: [...t.wallLevels] },
    },
    calendar: {
      top: 40,
      left: 32,
      right: 8,
      bottom: 0,
      range: start && end ? [start, end] : undefined,
      cellSize: ['auto', 15],
      dayLabel: { color: t.text3, nameMap: [...DAY_LABELS], fontSize: 10 },
      monthLabel: { color: t.text3, nameMap: [...MONTH_LABELS], fontSize: 11 },
      yearLabel: { show: false },
      itemStyle: { color: t.wallEmpty, borderWidth: 2, borderColor: t.surface1 },
      splitLine: { show: false },
    },
    series: [
      {
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data,
      },
    ],
  } as EChartsOption
})
</script>

<template>
  <ChartCard :loading="loading" :error="error" :empty="empty" title="日历热力图" @retry="emit('retry')">
    <div class="flex flex-col gap-2">
      <VChart :option="option" autoresize class="h-44 w-full" />
      <p class="text-xs text-text-3 tabular-nums">
        记录 {{ summary.recorded }} 天 · 缺失 {{ summary.missing }} 天
        <template v-if="summary.highest">
          · 最高 {{ summary.highest.score }}（{{ summary.highest.date.slice(5) }}）
        </template>
        <template v-if="summary.lowest">
          · 最低 {{ summary.lowest.score }}（{{ summary.lowest.date.slice(5) }}）
        </template>
      </p>
    </div>
  </ChartCard>
</template>

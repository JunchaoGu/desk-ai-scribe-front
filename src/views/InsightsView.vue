<script setup lang="ts">
/**
 * 洞察页：强可视化主链路。
 * 范围切换（近7天/近4周/近1月/近12周）驱动全部图表；
 * 布局：状态主折线 → 五维趋势 → 预测+雷达 → AI 诊断。
 * 数值一律来自 api.getReportStats(range)，组件内不做求和/均值/拟合。
 */
import { computed, onMounted, ref, watch } from 'vue'
import '@/lib/echarts'
import { api } from '@/api'
import type { ReportRange, ReportStats } from '@/api'
import { useHabitsStore } from '@/stores/habits'
import { toErrorMessage } from '@/lib/error'
import StatusHeroChart from '@/components/insights/StatusHeroChart.vue'
import DimensionTrendGrid from '@/components/insights/DimensionTrendGrid.vue'
import ForecastCard from '@/components/insights/ForecastCard.vue'
import RadarCompareCard from '@/components/insights/RadarCompareCard.vue'
import WeeklyBarCard from '@/components/insights/WeeklyBarCard.vue'
import AiDiagnosisPanel from '@/components/insights/AiDiagnosisPanel.vue'

const RANGE_OPTIONS: { label: string; value: ReportRange; desc: string }[] = [
  { label: '近7天', value: '7d', desc: '高频波动' },
  { label: '近4周', value: '4w', desc: '月内节奏' },
  { label: '近1月', value: '1m', desc: '月度走势' },
  { label: '近12周', value: '12w', desc: '季度长线' },
]

const habitsStore = useHabitsStore()

const range = ref<ReportRange>('7d')
const stats = ref<ReportStats | null>(null)
const isLoading = ref(false)
const error = ref<string | null>(null)
/** 切换 range 时给主图一个短暂 key，强化「图表已刷新」感知 */
const chartTick = ref(0)

async function load(): Promise<void> {
  isLoading.value = true
  error.value = null
  try {
    stats.value = await api.getReportStats(range.value)
    chartTick.value += 1
  } catch (e) {
    error.value = toErrorMessage(e)
  } finally {
    isLoading.value = false
  }
}

watch(range, () => {
  void load()
})

onMounted(() => {
  void load()
  void habitsStore.load()
})

const cardProps = computed(() => ({
  stats: stats.value,
  habits: habitsStore.items,
  loading: isLoading.value,
  error: error.value,
}))

const activeRange = computed(() => RANGE_OPTIONS.find((o) => o.value === range.value))
</script>

<template>
  <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-6 py-6">
    <header class="page-head">
      <div>
        <h1 class="text-xl font-semibold text-text-1">洞察</h1>
        <p class="page-sub">用折线看清状态起伏，再用 AI 诊断收束结论</p>
      </div>
      <p class="page-disclaimer">预测与诊断为估计性质，仅供参考</p>
    </header>

    <!-- 时间筛选：主操作区，切换即刷新图表 -->
    <section class="range-bar" aria-label="统计范围">
      <div class="range-tabs" role="tablist">
        <button
          v-for="opt in RANGE_OPTIONS"
          :key="opt.value"
          type="button"
          role="tab"
          :aria-selected="range === opt.value"
          class="range-tab"
          :class="{ 'is-active': range === opt.value }"
          @click="range = opt.value"
        >
          <span class="range-label">{{ opt.label }}</span>
          <span class="range-desc">{{ opt.desc }}</span>
        </button>
      </div>
      <p class="range-active tabular-nums">
        当前查看：
        <strong>{{ activeRange?.label }}</strong>
        · 图表已按该窗口重绘
      </p>
    </section>

    <!-- C 位：状态 / 积极 / 缺口 -->
    <StatusHeroChart
      :key="`hero-${chartTick}`"
      v-bind="cardProps"
      :range="range"
      @retry="load"
    />

    <!-- 五维独立趋势 -->
    <DimensionTrendGrid :key="`dim-${chartTick}`" v-bind="cardProps" @retry="load" />

    <!-- 预测 + 雷达 + 周柱：次级可视化 -->
    <div class="mid-grid">
      <ForecastCard :key="`fc-${chartTick}`" v-bind="cardProps" @retry="load" />
      <div class="mid-side">
        <RadarCompareCard :key="`rd-${chartTick}`" v-bind="cardProps" @retry="load" />
        <WeeklyBarCard :key="`wk-${chartTick}`" v-bind="cardProps" @retry="load" />
      </div>
    </div>

    <!-- 底部 AI 总诊断 -->
    <AiDiagnosisPanel :key="`ai-${chartTick}`" v-bind="cardProps" @retry="load" />
  </main>
</template>

<style scoped>
.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.page-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-3);
}

.page-disclaimer {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
}

.range-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-1);
  background:
    linear-gradient(
      120deg,
      color-mix(in srgb, var(--brand) 10%, var(--surface-1)),
      var(--surface-1) 55%
    );
}

.range-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 720px) {
  .range-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.range-tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  color: var(--text-2);
  cursor: pointer;
  text-align: left;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;
}

.range-tab:hover {
  color: var(--text-1);
  border-color: var(--border-2);
}

.range-tab.is-active {
  color: var(--text-1);
  border-color: color-mix(in srgb, var(--brand) 55%, var(--border-1));
  background: color-mix(in srgb, var(--brand) 12%, var(--surface-1));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--brand) 35%, transparent);
}

.range-label {
  font-size: 14px;
  font-weight: 600;
}

.range-desc {
  font-size: 11px;
  color: var(--text-3);
}

.range-tab.is-active .range-desc {
  color: var(--text-2);
}

.range-active {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
}

.range-active strong {
  color: var(--brand);
  font-weight: 600;
}

.mid-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

@media (max-width: 900px) {
  .mid-grid {
    grid-template-columns: 1fr;
  }
}

.mid-side {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>

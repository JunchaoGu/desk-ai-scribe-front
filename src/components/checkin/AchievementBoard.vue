<script setup lang="ts">
/**
 * 首页成果看板：连续天数 C 位 + 语义指标卡片 + 今日总分环。
 * 全部数字来自 api.getTodaySummary()；slogan 仅为展示派生，不算分。
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { NButton } from 'naive-ui'
import {
  CalendarDays,
  ChartNoAxesColumn,
  CircleCheck,
  Flame,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trophy,
} from 'lucide-vue-next'
import { api } from '@/api'
import type { TodaySummary } from '@/api'
import { useCheckinStore } from '@/stores/checkin'
import { toErrorMessage } from '@/lib/error'
import ScoreRing from './ScoreRing.vue'

const summary = ref<TodaySummary | null>(null)
const isLoading = ref(false)
const error = ref<string | null>(null)
const displayScore = ref<number | null>(null)

const checkin = useCheckinStore()
let rafId: number | null = null

function animateScoreTo(target: number | null, duration = 600): void {
  if (rafId !== null) cancelAnimationFrame(rafId)
  if (target === null) {
    displayScore.value = null
    return
  }
  const from = typeof displayScore.value === 'number' ? displayScore.value : 0
  const start = performance.now()
  const step = (now: number): void => {
    const progress = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - progress, 3)
    displayScore.value = Math.round(from + (target - from) * eased)
    rafId = progress < 1 ? requestAnimationFrame(step) : null
  }
  rafId = requestAnimationFrame(step)
}

async function loadSummary(animate = false): Promise<void> {
  isLoading.value = true
  error.value = null
  try {
    const next = await api.getTodaySummary()
    summary.value = next
    if (animate) animateScoreTo(next.todayScore)
    else displayScore.value = next.todayScore
  } catch (e) {
    error.value = toErrorMessage(e)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => void loadSummary())

const stopWatch = watch(
  () => checkin.lastSaved,
  (event) => {
    if (event) void loadSummary(true)
  },
)
onUnmounted(() => {
  stopWatch()
  if (rafId !== null) cancelAnimationFrame(rafId)
})

const completenessPct = computed(() => {
  const value = summary.value?.completeness
  if (value === undefined || value === null) return null
  return Math.round(value * 100)
})

type SloganKind = 'new_high' | 'steady' | 'restart'

const slogan = computed(() => {
  const s = summary.value
  if (!s) return null
  let kind: SloganKind
  if (s.streak === 0) kind = 'restart'
  else if (s.streak === s.bestStreak) kind = 'new_high'
  else kind = 'steady'
  const map = {
    new_high: {
      icon: Sparkles,
      text: '太棒了，正在刷新你的连续记录',
    },
    steady: {
      icon: Flame,
      text: '保持节奏，稳步前进',
    },
    restart: {
      icon: RotateCcw,
      text: '重新出发，每一次开始都很厉害',
    },
  } as const
  return { kind, ...map[kind] }
})

const cards = computed(() => {
  const s = summary.value
  return [
    {
      key: 'best',
      icon: Trophy,
      title: '历史最长连续',
      value: s ? `${s.bestStreak} 天` : '—',
      hint: '你曾经做到的最长坚持',
    },
    {
      key: 'year',
      icon: CalendarDays,
      title: '累计打卡',
      value: s ? `${s.yearCheckedDays} 天` : '—',
      hint: '今年已经坚持了这么久',
    },
    {
      key: '30d',
      icon: CircleCheck,
      title: '近 30 完成',
      value: s ? `${s.last30Done}/30` : '—',
      hint:
        completenessPct.value !== null
          ? `近 30 天打卡完成率 ${completenessPct.value}%`
          : '近 30 天打卡完成情况',
    },
    {
      key: 'week',
      icon: ChartNoAxesColumn,
      title: '本周均分',
      value: s && s.weekAvg !== null ? String(s.weekAvg) : '—',
      hint: '本周整体状态得分',
    },
  ]
})
</script>

<template>
  <section class="board" :aria-busy="isLoading" aria-label="成果看板">
    <div v-if="isLoading && !summary" class="board-skeleton" aria-hidden="true">
      <div class="skeleton-pulse h-16 w-64" />
      <div class="skeleton-pulse h-4 w-80" />
      <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div v-for="i in 4" :key="i" class="skeleton-pulse h-24 rounded-lg" />
      </div>
    </div>

    <div v-else-if="error && !summary" class="flex items-center gap-3">
      <p class="text-sm text-error">{{ error }}</p>
      <NButton size="small" @click="loadSummary()">
        <template #icon><RotateCw :size="14" /></template>
        重试
      </NButton>
    </div>

    <template v-else-if="summary">
      <div class="hero">
        <div class="hero-main">
          <p class="hero-label">已连续打卡</p>
          <p class="hero-streak tabular-nums">
            <span class="hero-number">{{ summary.streak }}</span>
            <span class="hero-unit">天</span>
          </p>
          <p class="hero-sub tabular-nums">
            累计打卡 {{ summary.yearCheckedDays }} 天
            <span class="hero-dot" aria-hidden="true">·</span>
            近 30 天完整度 {{ completenessPct ?? '—' }}%
          </p>
          <p v-if="slogan" class="hero-slogan">
            <component :is="slogan.icon" :size="14" aria-hidden="true" />
            <span>{{ slogan.text }}</span>
          </p>
        </div>
        <div class="hero-score">
          <ScoreRing :score="displayScore" :size="80" />
          <div class="hero-score-meta">
            <span class="text-xs text-text-3">今日总分</span>
            <span v-if="displayScore === null" class="text-xs text-text-3">暂无评分</span>
            <span v-else class="text-sm font-semibold tabular-nums text-text-1">{{ displayScore }}</span>
          </div>
        </div>
      </div>

      <div class="cards">
        <article v-for="card in cards" :key="card.key" class="metric-card">
          <div class="metric-head">
            <component :is="card.icon" class="metric-icon" :size="16" aria-hidden="true" />
            <span class="metric-title">{{ card.title }}</span>
          </div>
          <p class="metric-value tabular-nums">{{ card.value }}</p>
          <p class="metric-hint">{{ card.hint }}</p>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped>
.board {
  display: flex;
  flex-direction: column;
  gap: var(--space-card);
  padding: var(--space-card);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-1);
  background:
    radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--brand) 14%, transparent), transparent 55%),
    var(--surface-1);
}

.board-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.hero-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.hero-label {
  font-size: 13px;
  color: var(--text-2);
}

.hero-streak {
  display: flex;
  align-items: baseline;
  gap: 8px;
  line-height: 1;
}

.hero-number {
  font-size: clamp(2.75rem, 6vw, 3.75rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--brand);
}

.hero-unit {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-1);
}

.hero-sub {
  font-size: 13px;
  color: var(--text-2);
}

.hero-dot {
  margin: 0 6px;
  color: var(--text-3);
}

.hero-slogan {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  font-size: 13px;
  color: var(--text-1);
}

.hero-score {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--surface-2);
  border: 1px solid var(--border-1);
}

.hero-score-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (min-width: 768px) {
  .cards {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.metric-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-radius: var(--radius-md);
  background: var(--surface-2);
  border: 1px solid var(--border-1);
}

.metric-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.metric-icon {
  color: var(--brand);
  flex: none;
}

.metric-title {
  font-size: 12px;
  color: var(--text-2);
}

.metric-value {
  font-size: 1.35rem;
  font-weight: 600;
  color: var(--text-1);
  line-height: 1.2;
}

.metric-hint {
  font-size: 12px;
  color: var(--text-3);
  line-height: 1.4;
}
</style>

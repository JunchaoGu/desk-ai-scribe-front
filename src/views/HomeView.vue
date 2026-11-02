<script setup lang="ts">
/**
 * 总览页：成果看板 → 打卡墙 → 洞察预览 → 小结钩子 → 今日打卡。
 * 日记忆卡抽屉通过路由 query（?day=YYYY-MM-DD）同步状态。
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { Sparkles } from 'lucide-vue-next'
import ContributionWall from '@/components/wall/ContributionWall.vue'
import AchievementBoard from '@/components/checkin/AchievementBoard.vue'
import CheckinPanel from '@/components/checkin/CheckinPanel.vue'
import DayDrawer from '@/components/checkin/DayDrawer.vue'
import InsightPreview from '@/components/insights/InsightPreview.vue'
import { useWallStore } from '@/stores/wall'
import { DATE_FORMAT } from '@/lib/date'

const route = useRoute()
const router = useRouter()
const wallStore = useWallStore()

const dayParam = computed<string | null>(() => {
  const day = route.query.day
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  if (dayjs(day).format(DATE_FORMAT) !== day) return null
  return day
})

function openDay(date: string): void {
  if (dayParam.value === null) void router.push({ query: { day: date } })
  else void router.replace({ query: { day: date } })
}

function closeDay(): void {
  if (router.options.history.state.back) router.back()
  else void router.replace({ query: {} })
}

function onWallSelect(date: string): void {
  openDay(date)
}

function onDayChanged(): void {
  void wallStore.load(2026)
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-6 py-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-xl font-semibold text-text-1">总览</h1>
      <p class="text-sm text-text-3">先看见坚持成果，再完成今日记录</p>
    </header>

    <AchievementBoard />
    <ContributionWall :year="2026" @select="onWallSelect" />
    <InsightPreview />

    <p class="checkin-hook">
      <Sparkles :size="14" aria-hidden="true" />
      <span>填写完成后，自动生成本日小结，同步更新你的状态趋势</span>
    </p>

    <CheckinPanel :suspended="dayParam !== null" @open-day="onWallSelect" />
    <DayDrawer :date="dayParam" @close="closeDay" @changed="onDayChanged" />
  </main>
</template>

<style scoped>
.checkin-hook {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 0 2px;
  font-size: 13px;
  color: var(--text-3);
}
</style>

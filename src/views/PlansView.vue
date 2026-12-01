<script setup lang="ts">
/**
 * 今日规划页：左侧便签编辑 → 右侧历史便签下拉栏。
 * 一天一张便签，保存走 api；今天以外的便签进入历史栏。
 */
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import type { DailyPlan } from '@/api'
import { todayStr } from '@/lib/date'
import { toErrorMessage } from '@/lib/error'
import PlanStickyNote from '@/components/plans/PlanStickyNote.vue'
import PlanHistoryPanel from '@/components/plans/PlanHistoryPanel.vue'
import ErrorBlock from '@/components/common/ErrorBlock.vue'

const today = todayStr()

function emptyPlan(date: string): DailyPlan {
  return { date, note: '', updatedAt: '' }
}

/** 脏比较只关心便签内容，不关心保存时间 */
function serialize(plan: DailyPlan): string {
  return plan.note
}

const plan = ref<DailyPlan>(emptyPlan(today))
const savedSnapshot = ref(serialize(plan.value))
const history = ref<DailyPlan[]>([])
/** 左侧当前查看的历史便签；null 表示今天 */
const selectedPlan = ref<DailyPlan | null>(null)

const isLoadingPlan = ref(true)
const isLoadingHistory = ref(true)
const isSaving = ref(false)

const planError = ref<string | null>(null)
const historyError = ref<string | null>(null)
const saveError = ref<string | null>(null)

const dirty = computed(() => serialize(plan.value) !== savedSnapshot.value)
const selectedDate = computed(() => selectedPlan.value?.date ?? null)

function selectHistory(item: DailyPlan): void {
  selectedPlan.value = item
  // 窄屏时左侧便签在上方，滚回顶部才能看到选中的历史内容
  if (window.matchMedia('(max-width: 900px)').matches) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

function backToToday(): void {
  selectedPlan.value = null
}

async function loadPlan(): Promise<void> {
  isLoadingPlan.value = true
  planError.value = null
  try {
    const loaded = await api.getPlan(today)
    plan.value = loaded ?? emptyPlan(today)
    savedSnapshot.value = serialize(plan.value)
  } catch (e) {
    planError.value = toErrorMessage(e)
  } finally {
    isLoadingPlan.value = false
  }
}

async function loadHistory(): Promise<void> {
  isLoadingHistory.value = true
  historyError.value = null
  try {
    const all = await api.getPlanHistory()
    history.value = all.filter((item) => item.date !== today)
  } catch (e) {
    historyError.value = toErrorMessage(e)
  } finally {
    isLoadingHistory.value = false
  }
}

async function save(): Promise<void> {
  if (isSaving.value) return
  isSaving.value = true
  saveError.value = null
  try {
    const saved = await api.savePlan(plan.value)
    plan.value = saved
    savedSnapshot.value = serialize(saved)
  } catch (e) {
    saveError.value = toErrorMessage(e)
  } finally {
    isSaving.value = false
  }
}

onMounted(() => {
  void loadPlan()
  void loadHistory()
})
</script>

<template>
  <main class="plan-page mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-6 py-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-xl font-semibold text-text-1">今日规划</h1>
      <p class="text-sm text-text-3">把今天要完成的事写在便签上，点击历史便签可回看</p>
    </header>

    <div class="plan-layout">
      <section class="plan-main" aria-label="规划便签">
        <PlanStickyNote
          v-if="selectedPlan !== null"
          key="history-note"
          :plan="selectedPlan"
          readonly
          @back="backToToday"
        />

        <div
          v-else-if="isLoadingPlan"
          class="plan-skeleton skeleton-pulse"
          aria-busy="true"
          aria-label="正在加载今日便签"
        />

        <div
          v-else-if="planError !== null"
          class="plan-error rounded-lg border border-border-1 bg-surface-1 p-4"
        >
          <ErrorBlock :error="planError" @retry="loadPlan" />
        </div>

        <PlanStickyNote
          v-else
          key="today-note"
          v-model:plan="plan"
          :dirty="dirty"
          :saving="isSaving"
          :error="saveError"
          @save="save"
        />
      </section>

      <PlanHistoryPanel
        :plans="history"
        :selected-date="selectedDate"
        :loading="isLoadingHistory"
        :error="historyError"
        @select="selectHistory"
        @retry="loadHistory"
      />
    </div>
  </main>
</template>

<style scoped>
/* 页面撑满顶栏以下的视口，右侧历史栏因此能一列拉到页底 */
.plan-page {
  min-height: calc(100vh - 56px);
}

.plan-layout {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 16px;
  align-items: stretch;
  min-height: 0;
}

.plan-main {
  display: flex;
  min-width: 0;
  min-height: 0;
}

.plan-main > * {
  flex: 1;
  min-width: 0;
}

.plan-skeleton {
  min-height: 460px;
  border-radius: var(--radius-lg);
}

.plan-error {
  align-self: flex-start;
}

@media (max-width: 900px) {
  .plan-layout {
    flex: none;
    grid-template-columns: 1fr;
  }

  .plan-main {
    display: block;
  }

  .plan-main > * {
    width: 100%;
  }
}
</style>

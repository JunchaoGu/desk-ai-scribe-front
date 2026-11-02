<script setup lang="ts">
/**
 * 目标页：战况 Banner → 工具栏 → 年/月/周纵向分层列表 → 回顾 + 引导。
 * 全部目标一次加载，按 year → month → week 向下平铺；卡片内含「目标拆解」占位。
 */
import { computed, onMounted, ref } from 'vue'
import { NButton } from 'naive-ui'
import { Plus } from 'lucide-vue-next'
import type { Goal } from '@/api'
import { useGoalsStore } from '@/stores/goals'
import type { GoalItem } from '@/stores/goals'
import { useHabitsStore } from '@/stores/habits'
import GoalCard from '@/components/goals/GoalCard.vue'
import GoalForm from '@/components/goals/GoalForm.vue'
import GoalsBattleBanner from '@/components/goals/GoalsBattleBanner.vue'
import GoalsReviewStrip from '@/components/goals/GoalsReviewStrip.vue'
import GoalsGuideCard from '@/components/goals/GoalsGuideCard.vue'
import ErrorBlock from '@/components/common/ErrorBlock.vue'
import EmptyBlock from '@/components/common/EmptyBlock.vue'

const PERIOD_SECTIONS: {
  period: Goal['period']
  title: string
  subtitle: string
}[] = [
  { period: 'year', title: '年度目标', subtitle: '定方向，可拆到月与周' },
  { period: 'month', title: '月度目标', subtitle: '承接年度，落到本月节奏' },
  { period: 'week', title: '本周目标', subtitle: '本周可执行、可打卡' },
]

const goalsStore = useGoalsStore()
const habitsStore = useHabitsStore()

const showForm = ref(false)
const editingGoal = ref<Goal | null>(null)
const initialGoal = ref<Partial<Goal> | null>(null)

onMounted(() => {
  void goalsStore.loadAll()
  void habitsStore.load()
})

function itemsOf(period: Goal['period']): GoalItem[] {
  if (period === 'year') return goalsStore.yearItems
  if (period === 'month') return goalsStore.monthItems
  return goalsStore.weekItems
}

const sections = computed(() =>
  PERIOD_SECTIONS.map((sec) => ({
    ...sec,
    items: itemsOf(sec.period),
  })),
)

const TEMPLATES: { label: string; initial: Partial<Goal> }[] = [
  {
    label: '今年运动 ≥ 150 次',
    initial: {
      title: '今年运动至少 150 次',
      period: 'year',
      habitId: 'exercise',
      metric: 'count',
      op: 'gte',
      target: 150,
    },
  },
  {
    label: '本月学习 ≥ 20 小时',
    initial: {
      title: '本月累计学习 20 小时',
      period: 'month',
      habitId: 'study',
      metric: 'sum',
      op: 'gte',
      target: 1200,
    },
  },
  {
    label: '每周运动 ≥ 4 次',
    initial: {
      title: '每周运动至少 4 次',
      period: 'week',
      habitId: 'exercise',
      metric: 'count',
      op: 'gte',
      target: 4,
    },
  },
  {
    label: '每周喝酒 ≤ 1 次',
    initial: {
      title: '每周饮酒不超过 1 次',
      period: 'week',
      habitId: 'alcohol',
      metric: 'limit',
      op: 'lte',
      target: 1,
    },
  },
]

function openNew(initial: Partial<Goal> | null = null): void {
  editingGoal.value = null
  initialGoal.value = initial
  showForm.value = true
}

function openEdit(goal: Goal): void {
  editingGoal.value = goal
  initialGoal.value = null
  showForm.value = true
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-6 py-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-xl font-semibold text-text-1">目标</h1>
      <p class="text-sm text-text-3">年度定方向，月度承接，本周落地；每项目标可继续拆解</p>
    </header>

    <GoalsBattleBanner period="all" :items="goalsStore.items" />

    <section class="toolbar">
      <p class="toolbar-hint">按层级向下平铺：年 → 月 → 周</p>
      <NButton type="primary" @click="openNew()">
        <template #icon><Plus :size="14" /></template>
        新建目标
      </NButton>
    </section>

    <div
      v-if="goalsStore.isLoading && goalsStore.items.length === 0"
      class="goal-stack"
      aria-busy="true"
    >
      <div v-for="i in 4" :key="i" class="skeleton-pulse h-[168px] rounded-lg" aria-hidden="true" />
    </div>

    <div
      v-else-if="goalsStore.error && goalsStore.items.length === 0"
      class="rounded-lg border border-border-1 bg-surface-1 p-4"
    >
      <ErrorBlock :error="goalsStore.error" @retry="goalsStore.loadAll()" />
    </div>

    <div
      v-else-if="goalsStore.items.length === 0"
      class="rounded-lg border border-border-1 bg-surface-1"
    >
      <EmptyBlock text="还没有任何目标">
        <div class="flex flex-wrap items-center justify-center gap-2">
          <NButton
            v-for="tpl in TEMPLATES"
            :key="tpl.label"
            size="small"
            @click="openNew(tpl.initial)"
          >
            从模板添加：{{ tpl.label }}
          </NButton>
        </div>
      </EmptyBlock>
    </div>

    <div v-else class="goal-stack">
      <section v-for="sec in sections" :key="sec.period" class="period-section">
        <header class="period-head">
          <div>
            <h2 class="period-title">{{ sec.title }}</h2>
            <p class="period-sub">{{ sec.subtitle }}</p>
          </div>
          <span class="period-count tabular-nums">{{ sec.items.length }} 项</span>
        </header>

        <div v-if="sec.items.length === 0" class="period-empty">
          <p>这一层还没有目标</p>
          <NButton size="tiny" quaternary @click="openNew({ period: sec.period })">
            在此层新建
          </NButton>
        </div>

        <div v-else class="period-list">
          <GoalCard
            v-for="item in sec.items"
            :key="item.goal.id"
            :goal="item.goal"
            :progress="item.progress"
            :habits="habitsStore.items"
            @edit="openEdit"
          />
        </div>
      </section>
    </div>

    <div class="footer-stack">
      <GoalsReviewStrip period="week" :items="goalsStore.weekItems" />
      <GoalsGuideCard :templates="TEMPLATES" @create="openNew" />
    </div>

    <GoalForm
      v-model:show="showForm"
      :goal="editingGoal"
      :initial="initialGoal"
      :habits="habitsStore.items"
    />
  </main>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-1);
  background: var(--surface-1);
}

.toolbar-hint {
  margin: 0;
  font-size: 13px;
  color: var(--text-3);
}

.goal-stack {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.period-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.period-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-1);
}

.period-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-1);
}

.period-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-3);
}

.period-count {
  font-size: 12px;
  color: var(--text-3);
}

.period-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.period-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px dashed var(--border-1);
  background: var(--surface-1);
  color: var(--text-3);
  font-size: 13px;
}

.period-empty p {
  margin: 0;
}

.footer-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>

/**
 * 目标 store：只封装对 api 的调用与加载/保存状态，不含业务计算。
 * 列表默认一次加载 year + month + week，供页面按层级纵向平铺。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { Goal, GoalProgress } from '@/api'
import { toErrorMessage } from '@/lib/error'

export type GoalItem = { goal: Goal; progress: GoalProgress }

const PERIOD_ORDER: Goal['period'][] = ['year', 'month', 'week']

export const useGoalsStore = defineStore('goals', () => {
  const items = ref<GoalItem[]>([])
  const isLoading = ref(false)
  const isSaving = ref(false)
  const error = ref<string | null>(null)

  const yearItems = computed(() => items.value.filter((i) => i.goal.period === 'year'))
  const monthItems = computed(() => items.value.filter((i) => i.goal.period === 'month'))
  const weekItems = computed(() => items.value.filter((i) => i.goal.period === 'week'))

  async function loadAll(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const batches = await Promise.all(PERIOD_ORDER.map((p) => api.getGoals(p)))
      items.value = batches.flat()
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isLoading.value = false
    }
  }

  async function save(goal: Goal): Promise<Goal | null> {
    isSaving.value = true
    error.value = null
    try {
      const saved = await api.saveGoal(goal)
      await loadAll()
      return saved
    } catch (e) {
      error.value = toErrorMessage(e)
      return null
    } finally {
      isSaving.value = false
    }
  }

  async function remove(id: string): Promise<void> {
    isSaving.value = true
    error.value = null
    try {
      await api.deleteGoal(id)
      items.value = items.value.filter((i) => i.goal.id !== id)
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isSaving.value = false
    }
  }

  return {
    items,
    yearItems,
    monthItems,
    weekItems,
    isLoading,
    isSaving,
    error,
    loadAll,
    save,
    remove,
  }
})

/**
 * 习惯定义 store：只封装对 api 的调用与加载/错误状态，不含业务计算。
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { HabitDef } from '@/api'
import { toErrorMessage } from '@/lib/error'

export const useHabitsStore = defineStore('habits', () => {
  const items = ref<HabitDef[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      items.value = await api.getHabits()
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isLoading.value = false
    }
  }

  return { items, isLoading, error, load }
})

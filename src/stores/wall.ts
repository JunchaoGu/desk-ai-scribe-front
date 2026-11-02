/**
 * 打卡墙 store：只封装对 api 的调用与加载/错误状态，不含业务计算。
 * 未记录(null) 与 0 分的区分由 DailyScore（total/维度为 null）承载，界面据此渲染。
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { DailyLog, DailyScore } from '@/api'
import { toErrorMessage } from '@/lib/error'

export const useWallStore = defineStore('wall', () => {
  const logs = ref<DailyLog[]>([])
  const scores = ref<DailyScore[]>([])
  const year = ref<number | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function load(y: number): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const result = await api.getWall(y)
      logs.value = result.logs
      scores.value = result.scores
      year.value = y
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isLoading.value = false
    }
  }

  return { logs, scores, year, isLoading, error, load }
})

/**
 * 全局 UI store：只封装对 api 的调用与加载/错误状态，不含业务计算。
 * 当前承载数据状态（ok / retrying / file_locked）。
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import { toErrorMessage } from '@/lib/error'

export type DataStatus = Awaited<ReturnType<typeof api.getDataStatus>>

export const useUiStore = defineStore('ui', () => {
  const dataStatus = ref<DataStatus | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function loadDataStatus(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      dataStatus.value = await api.getDataStatus()
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isLoading.value = false
    }
  }

  return { dataStatus, isLoading, error, loadDataStatus }
})

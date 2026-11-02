/**
 * 数据状态轮询：api.getDataStatus（ok 绿 / retrying 黄 / file_locked 红）。
 * 每 30s 轮询一次；组件卸载时停止。
 */
import { onMounted, onUnmounted, ref } from 'vue'
import { api } from '@/api'

export type DataStatus = Awaited<ReturnType<typeof api.getDataStatus>>

const POLL_INTERVAL = 30_000

export function useDataStatus() {
  const status = ref<DataStatus | null>(null)
  let timer: number | null = null

  async function refresh(): Promise<void> {
    try {
      status.value = await api.getDataStatus()
    } catch {
      // 查询失败保持上次状态，不打断用户
    }
  }

  onMounted(() => {
    void refresh()
    timer = window.setInterval(() => void refresh(), POLL_INTERVAL)
  })

  onUnmounted(() => {
    if (timer !== null) window.clearInterval(timer)
  })

  return { status, refresh }
}

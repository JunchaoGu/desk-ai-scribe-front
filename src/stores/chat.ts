/**
 * 教练对话 store：只封装对 api.streamChat 的调用与流式组装状态，不含业务计算。
 *
 * 事件协议（见 types.ChatStreamEvent）：
 * - assistant 起始消息（空内容占位）→ delta 增量追加 → tool 消息 → 继续 delta
 *   → 同 id 的完整 assistant 消息（按 id 替换占位）。
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import dayjs from 'dayjs'
import { api } from '@/api'
import type { ChatMessage } from '@/api'
import { toErrorMessage } from '@/lib/error'

let nextId = 1
let controller: AbortController | null = null

export const useChatStore = defineStore('chat', () => {
  const messages = ref<ChatMessage[]>([])
  const isStreaming = ref(false)
  const error = ref<string | null>(null)

  async function send(sessionDate: string, text: string): Promise<void> {
    if (isStreaming.value) return
    error.value = null
    const userMsg: ChatMessage = {
      id: `m-${nextId++}`,
      role: 'user',
      content: text,
      createdAt: dayjs().toISOString(),
    }
    messages.value.push(userMsg)
    isStreaming.value = true
    controller = new AbortController()
    try {
      for await (const event of api.streamChat(sessionDate, text, controller.signal)) {
        if ('message' in event) {
          const message = event.message
          if (message.role === 'assistant') {
            const index = messages.value.findIndex((m) => m.id === message.id)
            if (index >= 0) messages.value[index] = message // 结束消息按 id 替换占位
            else messages.value.push(message)
          } else {
            messages.value.push(message)
          }
        } else {
          const target = messages.value.find((m) => m.id === event.messageId)
          if (target) target.content += event.delta
        }
      }
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isStreaming.value = false
      controller = null
    }
  }

  function stop(): void {
    controller?.abort()
  }

  return { messages, isStreaming, error, send, stop }
})

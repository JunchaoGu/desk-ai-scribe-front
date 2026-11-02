/**
 * 教练对话 store：
 * - 消息列表（按会话日期分组，localStorage 持久化，刷新后同一天历史仍在）；
 * - 流式输出：api.streamChat + AbortController（可停止生成，保留半截内容）；
 * - 提案动作：应用/暂不需要/撤销——全部走 api，成功后同步消息内 proposal 状态
 *   并通知 checkin store（首页打卡面板重载表单、草稿按题目 id 迁移）；
 * - 教练永远只是「提议」：不点应用，任何表单都不变化（前端只调 api，无旁路）。
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import dayjs from 'dayjs'
import { api } from '@/api'
import type { ChatMessage, FormChangeProposal } from '@/api'
import { toErrorMessage } from '@/lib/error'
import { todayStr } from '@/lib/date'
import { useCheckinStore } from '@/stores/checkin'

export const CHAT_HISTORY_PREFIX = 'lifelog:chat:'

function chatStorageKey(date: string): string {
  return CHAT_HISTORY_PREFIX + date
}

/** 本机历史中已存在的会话日期（用于日期下拉，不含今天，降序） */
export function listHistoryDates(): string[] {
  if (typeof localStorage === 'undefined') return []
  const dates: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && key.startsWith(CHAT_HISTORY_PREFIX)) {
      const date = key.slice(CHAT_HISTORY_PREFIX.length)
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date !== todayStr()) dates.push(date)
    }
  }
  return dates.sort((a, b) => (a < b ? 1 : -1))
}

export interface ProposalActionResult {
  ok: boolean
  version?: number
}

export const useCoachStore = defineStore('coach', () => {
  const sessionDate = ref(todayStr())
  const messages = ref<ChatMessage[]>([])
  const isLoading = ref(false)
  const isStreaming = ref(false)
  const streamingMessageId = ref<string | null>(null)
  const error = ref<string | null>(null)
  /** 每次流事件自增（视图据此判断是否滚动到底） */
  const streamTick = ref(0)

  let abortController: AbortController | null = null
  let localSeq = 0
  /** 本次发送是否已收到过任何流事件（用于失败时回滚刚入列的用户消息） */
  let hadEvents = false

  /* ---------- 历史持久化 ---------- */

  function persist(): void {
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(chatStorageKey(sessionDate.value), JSON.stringify(messages.value))
    } catch {
      /* 存储满/隐私模式：仅本次会话可用 */
    }
  }

  /**
   * 加载某天的历史。损坏的数据返回错误，由界面提供「清空并重试」。
   */
  async function load(date: string): Promise<boolean> {
    isLoading.value = true
    error.value = null
    sessionDate.value = date
    messages.value = []
    // 保证加载态可感知（localStorage 读取本身是同步的）
    await new Promise((r) => setTimeout(r, 150))
    try {
      const raw = localStorage.getItem(chatStorageKey(date))
      if (raw) {
        const parsed = JSON.parse(raw) as ChatMessage[]
        if (!Array.isArray(parsed)) throw new Error('历史数据不是消息数组')
        messages.value = parsed
      }
      return true
    } catch (e) {
      error.value = `历史记录读取失败：${toErrorMessage(e)}`
      messages.value = []
      return false
    } finally {
      isLoading.value = false
    }
  }

  /** 清空当前日期历史（错误恢复路径） */
  async function clearHistory(): Promise<void> {
    localStorage.removeItem(chatStorageKey(sessionDate.value))
    await load(sessionDate.value)
  }

  /* ---------- 流式发送 ---------- */

  function nextLocalId(prefix: string): string {
    localSeq += 1
    return `${prefix}-${Date.now().toString(36)}-${localSeq}`
  }

  function applyMessageEvent(message: ChatMessage): void {
    const existing = messages.value.find((m) => m.id === message.id)
    if (existing) {
      // 结束消息：同 id 替换占位消息（保留 tool 消息原位）
      const index = messages.value.indexOf(existing)
      messages.value[index] = message
    } else {
      messages.value.push(message)
    }
  }

  function applyDelta(messageId: string, delta: string): void {
    const target = messages.value.find((m) => m.id === messageId)
    if (target) target.content += delta
  }

  async function send(text: string): Promise<void> {
    if (isStreaming.value) return
    error.value = null
    hadEvents = false
    messages.value.push({
      id: nextLocalId('msg-u'),
      role: 'user',
      content: text,
      createdAt: dayjs().toISOString(),
    })
    persist()
    abortController = new AbortController()
    isStreaming.value = true
    streamingMessageId.value = null
    try {
      for await (const event of api.streamChat(sessionDate.value, text, abortController.signal)) {
        hadEvents = true
        streamTick.value += 1
        if ('message' in event) {
          applyMessageEvent(event.message)
          if (event.message.role === 'assistant' && event.message.content === '') {
            streamingMessageId.value = event.message.id
          }
          if (event.message.role === 'assistant' && event.message.content !== '') {
            streamingMessageId.value = null
          }
        } else {
          applyDelta(event.messageId, event.delta)
        }
      }
    } catch (e) {
      if (abortController.signal.aborted) {
        // 用户主动停止：保留已生成内容，不报错
      } else {
        error.value = toErrorMessage(e)
        // 完全没收到任何事件 → 回滚刚入列的用户消息（输入框保留文本，重试可再发）
        if (!hadEvents) {
          const last = messages.value[messages.value.length - 1]
          if (last?.role === 'user') messages.value.pop()
        }
      }
    } finally {
      isStreaming.value = false
      streamingMessageId.value = null
      abortController = null
      persist()
    }
  }

  function stop(): void {
    abortController?.abort()
  }

  /* ---------- 提案动作（教练只提议；不点应用表单绝不变化） ---------- */

  function updateProposal(proposalId: string, patch: Partial<FormChangeProposal>): void {
    const message = messages.value.find((m) => m.proposal?.id === proposalId)
    if (message?.proposal) Object.assign(message.proposal, patch)
  }

  async function applyProposal(proposalId: string): Promise<ProposalActionResult> {
    error.value = null
    try {
      const { form, proposal } = await api.applyFormChange(proposalId)
      updateProposal(proposalId, {
        status: proposal.status,
        resultingVersion: proposal.resultingVersion,
      })
      persist()
      const checkin = useCheckinStore()
      checkin.notifyFormChanged(form.version)
      return { ok: true, version: form.version }
    } catch (e) {
      error.value = toErrorMessage(e)
      return { ok: false }
    }
  }

  async function rejectProposal(proposalId: string): Promise<boolean> {
    error.value = null
    try {
      const proposal = await api.rejectFormChange(proposalId)
      updateProposal(proposalId, { status: proposal.status })
      persist()
      return true
    } catch (e) {
      error.value = toErrorMessage(e)
      return false
    }
  }

  async function revertProposal(proposalId: string): Promise<ProposalActionResult> {
    error.value = null
    try {
      const { form, proposal } = await api.revertFormChange(proposalId)
      updateProposal(proposalId, {
        status: proposal.status,
        resultingVersion: proposal.resultingVersion,
      })
      persist()
      const checkin = useCheckinStore()
      checkin.notifyFormChanged(form.version)
      return { ok: true, version: form.version }
    } catch (e) {
      error.value = toErrorMessage(e)
      return { ok: false }
    }
  }

  return {
    sessionDate,
    messages,
    isLoading,
    isStreaming,
    streamingMessageId,
    error,
    streamTick,
    load,
    clearHistory,
    send,
    stop,
    applyProposal,
    rejectProposal,
    revertProposal,
  }
})

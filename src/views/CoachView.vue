<script setup lang="ts">
/**
 * 教练对话页。
 *
 * - 顶部：会话日期（今天 · M月D日）下拉切换历史日期（localStorage 中有记录的日期）；
 * - 消息流：用户靠右 / 助手靠左（markdown），tool 消息折叠卡，带 proposal 的助手消息
 *   下方渲染 FormProposalCard；流式逐字输出 + 光标闪烁 + 停止生成；
 * - 底部输入：Enter 发送 / Shift+Enter 换行 / 发送中禁用；?prefill= 只填入不自动发送；
 * - 右侧「本次引用的记忆」可折叠（窄屏默认收起），点击高亮对应消息；
 * - 自动滚底，用户上滑时不强制拉回（显示「回到底部」按钮）；
 * - 三态：加载历史 / 网络错误（保留输入 + 重试）/ 空状态 4 个快捷问题。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import dayjs from 'dayjs'
import { NButton, NInput, NSelect } from 'naive-ui'
import { History, ListRestart, Send, Square } from 'lucide-vue-next'
import { listHistoryDates, useCoachStore } from '@/stores/coach'
import { todayStr } from '@/lib/date'
import MessageBubble from '@/components/coach/MessageBubble.vue'
import ToolCallCard from '@/components/coach/ToolCallCard.vue'
import MemoryPanel from '@/components/coach/MemoryPanel.vue'
import FormProposalCard from '@/components/coach/FormProposalCard.vue'
import ErrorBlock from '@/components/common/ErrorBlock.vue'

const QUICK_QUESTIONS = [
  '我这周状态怎么样？',
  '哪个习惯拖了后腿？',
  '帮我设定下周目标',
  '帮我加一道今日打卡题目',
] as const

const route = useRoute()
const coachStore = useCoachStore()

const inputText = ref('')
const sending = computed(() => coachStore.isStreaming)
const scrollEl = ref<HTMLElement | null>(null)
const pinnedToBottom = ref(true)
const memoryOpen = ref(false)
const highlightedId = ref<string | null>(null)

/* ---------- ?prefill= 只填入，不自动发送 ---------- */

const prefill = computed(() => (typeof route.query.prefill === 'string' ? route.query.prefill : ''))

onMounted(() => {
  // 窄屏默认收起记忆面板；桌面端默认展开
  memoryOpen.value = typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  inputText.value = prefill.value
  void coachStore.load(coachStore.sessionDate)
})

/* ---------- 会话日期切换 ---------- */

const dateOptions = computed(() => {
  const today = todayStr()
  const options = [
    { label: `今天 · ${dayjs(today).format('M月D日')}`, value: today },
    ...listHistoryDates().map((d) => ({ label: dayjs(d).format('M月D日'), value: d })),
  ]
  return options
})

async function switchDate(date: string): Promise<void> {
  if (coachStore.isStreaming) return
  await coachStore.load(date)
}

/* ---------- 发送 / 停止 ---------- */

async function handleSend(): Promise<void> {
  const text = inputText.value.trim()
  if (!text || sending.value) return
  await coachStore.send(text)
  if (!coachStore.error) inputText.value = ''
  await nextTick()
  pinnedToBottom.value = true
  scrollToBottom()
}

function handleRetry(): void {
  if (inputText.value.trim()) void handleSend()
}

function onInputKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    void handleSend()
  }
}

function quickAsk(question: string): void {
  inputText.value = question
  void handleSend()
}

/* ---------- 滚动：自动滚底，上滑不强制拉回 ---------- */

function onScroll(): void {
  const el = scrollEl.value
  if (!el) return
  pinnedToBottom.value = el.scrollTop + el.clientHeight >= el.scrollHeight - 48
}

function scrollToBottom(smooth = true): void {
  const el = scrollEl.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
}

watch(
  () => [coachStore.messages.length, coachStore.streamTick] as const,
  () => {
    if (pinnedToBottom.value) void nextTick(() => scrollToBottom(false))
  },
)

/* ---------- 记忆面板：点击高亮对应消息 ---------- */

let highlightTimer: number | null = null

function selectMemory(messageId: string): void {
  highlightedId.value = messageId
  const el = scrollEl.value?.querySelector(`[data-msg-id="${messageId}"]`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  if (highlightTimer !== null) window.clearTimeout(highlightTimer)
  highlightTimer = window.setTimeout(() => {
    highlightedId.value = null
  }, 1600)
}

/* ---------- 最新一条带记忆引用的助手消息 ---------- */

const latestAssistantWithRefs = computed(() => {
  for (let i = coachStore.messages.length - 1; i >= 0; i--) {
    const m = coachStore.messages[i]
    if (m.role === 'assistant' && m.memoryRefs?.length) return m
  }
  return null
})
</script>

<template>
  <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 px-6 py-6">
    <!-- 顶部：标题 + 会话日期 -->
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-text-1">教练</h1>
      <div class="flex items-center gap-2">
        <NSelect
          :value="coachStore.sessionDate"
          :options="dateOptions"
          :disabled="coachStore.isStreaming"
          size="small"
          class="w-44"
          aria-label="切换会话日期"
          @update:value="switchDate"
        />
        <NButton
          quaternary
          circle
          size="small"
          :title="memoryOpen ? '收起记忆面板' : '展开记忆面板'"
          @click="memoryOpen = !memoryOpen"
        >
          <template #icon><History :size="16" /></template>
        </NButton>
      </div>
    </header>

    <div class="flex flex-col gap-3 md:flex-row">
      <!-- 消息流 -->
      <section
        class="coach-chat flex min-h-[520px] min-w-0 flex-1 flex-col rounded-lg border border-border-1 bg-surface-1"
        aria-label="教练对话"
      >
        <div ref="scrollEl" class="coach-scroll" @scroll.passive="onScroll">
          <!-- 三态：加载历史 / 错误 / 空状态 / 消息 -->
          <div v-if="coachStore.isLoading" class="flex flex-col gap-3 p-4" aria-busy="true">
            <div class="skeleton-pulse h-4 w-1/3" aria-hidden="true" />
            <div class="skeleton-pulse h-4 w-2/3" aria-hidden="true" />
            <div class="skeleton-pulse h-4 w-1/2" aria-hidden="true" />
          </div>

          <div
            v-else-if="coachStore.error && coachStore.messages.length === 0"
            class="p-4"
          >
            <ErrorBlock
              :error="coachStore.error"
              retry-label="清空并重试"
              @retry="coachStore.clearHistory()"
            />
          </div>

          <div v-else-if="coachStore.messages.length === 0" class="coach-empty">
            <p class="text-sm text-text-2">我是你的复盘教练，从一条记录开始聊起：</p>
            <div class="grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
              <NButton
                v-for="q in QUICK_QUESTIONS"
                :key="q"
                size="small"
                @click="quickAsk(q)"
              >
                {{ q }}
              </NButton>
            </div>
          </div>

          <div v-else class="flex flex-col p-4">
            <template v-for="m in coachStore.messages" :key="m.id">
              <MessageBubble
                v-if="m.role === 'user' || m.role === 'assistant'"
                :message="m"
                :highlight="highlightedId === m.id"
                :streaming="coachStore.isStreaming && coachStore.streamingMessageId === m.id"
              />
              <ToolCallCard v-else-if="m.role === 'tool'" :message="m" />
              <FormProposalCard
                v-if="m.role === 'assistant' && m.proposal"
                :proposal="m.proposal"
              />
            </template>
          </div>

          <!-- 回到底部 -->
          <Transition name="coach-fade">
            <NButton
              v-if="!pinnedToBottom && coachStore.messages.length > 0"
              size="tiny"
              secondary
              class="coach-back-bottom"
              @click="scrollToBottom()"
            >
              <template #icon><ListRestart :size="13" /></template>
              回到底部
            </NButton>
          </Transition>
        </div>

        <!-- 错误横幅（发送失败：保留输入并显示重试） -->
        <div v-if="coachStore.error && coachStore.messages.length > 0" class="coach-error-banner" role="alert">
          <span class="text-xs text-error">{{ coachStore.error }}</span>
          <NButton size="tiny" @click="handleRetry">重试</NButton>
        </div>

        <!-- 底部输入 -->
        <footer class="coach-input">
          <NInput
            v-model:value="inputText"
            type="textarea"
            :autosize="{ minRows: 1, maxRows: 6 }"
            :disabled="sending"
            :placeholder="sending ? '教练正在输入…' : '问问教练，Enter 发送，Shift+Enter 换行'"
            @keydown="onInputKeydown"
          />
          <NButton
            type="primary"
            circle
            :disabled="!inputText.trim() && !sending"
            :title="sending ? '停止生成' : '发送'"
            @click="sending ? coachStore.stop() : handleSend()"
          >
            <template #icon>
              <Square v-if="sending" :size="14" />
              <Send v-else :size="15" />
            </template>
          </NButton>
        </footer>
      </section>

      <!-- 右侧：本次引用的记忆（窄屏默认收起） -->
      <MemoryPanel
        v-model:open="memoryOpen"
        class="w-full md:w-72 md:shrink-0"
        :message="latestAssistantWithRefs"
        @select="selectMemory"
      />
    </div>
  </main>
</template>

<style scoped>
.coach-chat {
  height: calc(100vh - 168px);
  min-height: 420px;
}

.coach-scroll {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
}

.coach-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 48px 16px;
}

.coach-back-bottom {
  position: sticky;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
}

.coach-fade-enter-active,
.coach-fade-leave-active {
  transition: opacity 0.15s ease;
}

.coach-fade-enter-from,
.coach-fade-leave-to {
  opacity: 0;
}

.coach-error-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 12px 8px;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--error) 40%, transparent);
  background: color-mix(in srgb, var(--error) 8%, transparent);
  border-radius: var(--radius-sm);
}

.coach-input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid var(--border-1);
}
</style>

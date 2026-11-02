<script setup lang="ts">
/**
 * 「本次引用的记忆」面板：展示最新一条助手消息的 memoryRefs。
 * 每条为「类别徽标 + 一句话标签」，点击后高亮并滚动到对应消息。
 * 窄屏默认收起（由父级控制 open 初值）。
 */
import { computed } from 'vue'
import { X } from 'lucide-vue-next'
import type { ChatMessage } from '@/api'

const props = defineProps<{
  /** 最新一条助手消息（含 memoryRefs） */
  message: ChatMessage | null
  open: boolean
}>()

const emit = defineEmits<{ 'update:open': [value: boolean]; select: [messageId: string] }>()

/** 类别徽标：按记忆 id 前缀映射（仅展示用途） */
const CATEGORY_BY_PREFIX: [string, string][] = [
  ['mem-form', '问卷'],
  ['mem-sleep', '睡眠'],
  ['mem-alcohol', '饮酒'],
  ['mem-keyday', '里程碑'],
]

function categoryOf(id: string): string {
  return CATEGORY_BY_PREFIX.find(([prefix]) => id.startsWith(prefix))?.[1] ?? '记忆'
}

const refs = computed(() => props.message?.memoryRefs ?? [])
</script>

<template>
  <aside v-show="open" class="memory-panel" aria-label="本次引用的记忆">
    <header class="memory-head">
      <h2 class="memory-title">本次引用的记忆</h2>
      <button
        type="button"
        class="memory-close"
        aria-label="收起记忆面板"
        @click="emit('update:open', false)"
      >
        <X :size="14" />
      </button>
    </header>
    <ul v-if="refs.length > 0" class="memory-list">
      <li v-for="ref in refs" :key="ref.id" class="memory-item">
        <button
          type="button"
          class="memory-button"
          :title="`定位到引用消息（${ref.label}）`"
          @click="message && emit('select', message.id)"
        >
          <span class="memory-badge">{{ categoryOf(ref.id) }}</span>
          <span class="memory-label">{{ ref.label }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="memory-empty">本次回答没有引用记忆</p>
  </aside>
</template>

<style scoped>
.memory-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  padding: 12px;
}

.memory-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.memory-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.memory-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-3);
  cursor: pointer;
}

.memory-close:hover {
  color: var(--text-1);
  background: var(--surface-2);
}

.memory-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.memory-button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  cursor: pointer;
  text-align: left;
}

.memory-button:hover {
  border-color: var(--brand);
}

.memory-badge {
  flex: none;
  font-size: 11px;
  line-height: 1.5;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  color: var(--info);
  border: 1px solid color-mix(in srgb, var(--info) 45%, transparent);
  background: color-mix(in srgb, var(--info) 10%, transparent);
}

.memory-label {
  font-size: 12px;
  color: var(--text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.memory-empty {
  font-size: 12px;
  color: var(--text-3);
  padding: 8px 0;
}
</style>

<script setup lang="ts">
/**
 * 工具调用卡：role='tool' 的可折叠小卡片，默认收起。
 * 仅展示消息自带的 tool.name / tool.summary，不做任何业务推断。
 */
import { ref } from 'vue'
import { ChevronDown, Wrench } from 'lucide-vue-next'
import type { ChatMessage } from '@/api'

defineProps<{ message: ChatMessage }>()

const open = ref(false)
</script>

<template>
  <div class="tool-card">
    <button type="button" class="tool-head" :aria-expanded="open" @click="open = !open">
      <Wrench :size="12" class="tool-icon" aria-hidden="true" />
      <span class="tool-label">工具调用</span>
      <span class="tool-name">{{ message.tool?.name }}</span>
      <ChevronDown :size="12" class="tool-chevron" :class="{ 'is-open': open }" aria-hidden="true" />
    </button>
    <div v-if="open" class="tool-body">
      <p class="tool-summary">{{ message.tool?.summary }}</p>
    </div>
  </div>
</template>

<style scoped>
.tool-card {
  margin: 4px 0;
  border: 1px dashed var(--border-1);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  overflow: hidden;
}

.tool-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 10px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 12px;
  color: var(--text-3);
}

.tool-head:hover {
  color: var(--text-2);
}

.tool-icon {
  color: var(--info);
}

.tool-label {
  font-weight: 500;
}

.tool-name {
  font-family: var(--font-mono, monospace);
  color: var(--text-2);
}

.tool-chevron {
  margin-left: auto;
  transition: transform 0.15s ease;
}

.tool-chevron.is-open {
  transform: rotate(180deg);
}

.tool-body {
  padding: 0 10px 8px;
}

.tool-summary {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-2);
}
</style>

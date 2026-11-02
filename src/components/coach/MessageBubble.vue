<script setup lang="ts">
/**
 * 单条聊天消息：用户靠右、助手靠左；助手消息 markdown-it 渲染 + DOMPurify 净化。
 * 流式输出中在助手消息尾部显示闪烁光标。
 */
import { computed } from 'vue'
import type { ChatMessage } from '@/api'
import { renderMarkdown } from '@/lib/markdown'

const props = defineProps<{
  message: ChatMessage
  /** 记忆面板点击时的高亮态 */
  highlight?: boolean
  /** 是否正在流式输出本条消息（显示光标） */
  streaming?: boolean
}>()

const isUser = computed(() => props.message.role === 'user')

/** 助手消息安全 HTML（markdown 渲染 + 净化） */
const rendered = computed(() => renderMarkdown(props.message.content))
</script>

<template>
  <div
    class="msg-row"
    :class="[isUser ? 'is-user' : 'is-assistant', { 'is-highlight': highlight }]"
    :data-msg-id="message.id"
  >
    <div class="msg-bubble">
      <template v-if="isUser">
        <p class="msg-user-text">{{ message.content }}</p>
      </template>
      <template v-else>
        <!-- v-html 内容已经 DOMPurify 净化 -->
        <div class="msg-md" v-html="rendered" />
        <span v-if="streaming" class="msg-cursor" aria-hidden="true" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.msg-row {
  display: flex;
  margin: 6px 0;
}

.msg-row.is-user {
  justify-content: flex-end;
}

.msg-row.is-assistant {
  justify-content: flex-start;
}

.msg-bubble {
  max-width: min(76%, 560px);
  border-radius: var(--radius-md);
  padding: 10px 14px;
  transition: box-shadow 0.3s ease;
}

.is-user .msg-bubble {
  background: color-mix(in srgb, var(--brand) 16%, var(--surface-1));
  border: 1px solid color-mix(in srgb, var(--brand) 30%, transparent);
}

.is-assistant .msg-bubble {
  background: var(--surface-2);
  border: 1px solid var(--border-1);
}

.is-highlight .msg-bubble {
  box-shadow: 0 0 0 2px var(--brand);
}

.msg-user-text {
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-1);
  white-space: pre-wrap;
  word-break: break-word;
}

.msg-md {
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-1);
  word-break: break-word;
}

/* 助手 Markdown 基础排版（不引入 typography 插件，仅覆盖常用元素） */
.msg-md :deep(p) {
  margin: 0 0 8px;
}

.msg-md :deep(p:last-child) {
  margin-bottom: 0;
}

.msg-md :deep(ul),
.msg-md :deep(ol) {
  margin: 0 0 8px;
  padding-left: 18px;
}

.msg-md :deep(li) {
  margin: 2px 0;
}

.msg-md :deep(code) {
  font-family: var(--font-mono, monospace);
  font-size: 13px;
  padding: 1px 5px;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  color: var(--text-1);
}

.msg-md :deep(pre) {
  margin: 0 0 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  overflow-x: auto;
}

.msg-md :deep(blockquote) {
  margin: 0 0 8px;
  padding-left: 10px;
  border-left: 2px solid var(--border-2);
  color: var(--text-2);
}

.msg-md :deep(a) {
  color: var(--brand);
}

.msg-cursor {
  display: inline-block;
  width: 8px;
  height: 15px;
  margin-left: 2px;
  vertical-align: text-bottom;
  background: var(--brand);
  animation: msg-blink 0.8s steps(1) infinite;
}

@keyframes msg-blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
}
</style>

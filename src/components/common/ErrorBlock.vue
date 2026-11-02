<script setup lang="ts">
/**
 * 统一错误态：错误卡片 + 可选重试按钮（样式全局去重，颜色走 tokens）。
 * 注意：刻意使用原生 <button> 而非 NButton——本组件被所有页面共享，
 * 引入 Naive UI 会把其内部依赖提升进共享 chunk 造成首屏体积膨胀。
 */
import { RotateCw } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    error: string
    /** 卡片标题，默认「加载失败」 */
    title?: string
    /** 是否显示重试按钮 */
    retry?: boolean
    /** 重试按钮文案 */
    retryLabel?: string
  }>(),
  { title: '加载失败', retry: true, retryLabel: '重试' },
)

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="flex flex-col items-start gap-3">
    <div class="eb-card" role="alert">
      <p class="text-sm font-medium text-error">{{ title }}</p>
      <p class="mt-1 text-xs text-text-2">{{ error }}</p>
    </div>
    <button v-if="retry" type="button" class="eb-retry" @click="emit('retry')">
      <RotateCw :size="14" aria-hidden="true" />
      {{ retryLabel }}
    </button>
  </div>
</template>

<style scoped>
.eb-card {
  width: 100%;
  border: 1px solid color-mix(in srgb, var(--error) 40%, transparent);
  background: color-mix(in srgb, var(--error) 8%, transparent);
  border-radius: var(--radius-md);
  padding: 12px 14px;
}

.eb-retry {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border: 1px solid var(--border-2);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-1);
  font-size: 13px;
  font-family: var(--font-sans);
  line-height: 1.5;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.eb-retry:hover {
  border-color: var(--brand);
  background: var(--surface-2);
}
</style>

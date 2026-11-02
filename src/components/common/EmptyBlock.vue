<script setup lang="ts">
/**
 * 统一空状态：居中文案 + 可选操作插槽。
 */
withDefaults(
  defineProps<{
    text: string
    /** 紧凑模式（无大间距，用于图表卡片内部等小区域） */
    compact?: boolean
  }>(),
  { compact: false },
)
</script>

<template>
  <div class="flex flex-col items-center gap-3" :class="compact ? 'px-4 py-6' : 'px-4 py-12'">
    <p class="text-sm" :class="compact ? 'text-text-3' : 'text-text-2'">{{ text }}</p>
    <slot />
  </div>
</template>

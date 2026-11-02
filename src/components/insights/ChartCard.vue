<script setup lang="ts">
/**
 * 洞察页卡片外壳：标题 + 骨架 / 错误重试 / 空数据三态 + 内容插槽。
 * 空数据时不渲染图表（也不渲染空坐标轴）。
 */
import ErrorBlock from '@/components/common/ErrorBlock.vue'
import EmptyBlock from '@/components/common/EmptyBlock.vue'

defineProps<{
  title: string
  loading: boolean
  error: string | null
  empty: boolean
  hint?: string
}>()

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <section class="chart-card" aria-label="图表卡片">
    <header class="chart-head">
      <h2 class="chart-title">{{ title }}</h2>
      <span v-if="hint" class="chart-hint">{{ hint }}</span>
      <slot name="extra" />
    </header>

    <div v-if="loading" class="flex flex-col gap-3 p-4" aria-busy="true">
      <div class="skeleton-pulse h-4 w-1/3" aria-hidden="true" />
      <div class="skeleton-pulse h-56 w-full" aria-hidden="true" />
    </div>

    <div v-else-if="error" class="p-4">
      <ErrorBlock :error="error" @retry="emit('retry')" />
    </div>

    <div v-else-if="empty" class="flex h-56 items-center justify-center">
      <EmptyBlock text="暂无数据" compact />
    </div>

    <div v-else class="chart-body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.chart-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.chart-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.chart-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-1);
}

.chart-hint {
  font-size: 11px;
  color: var(--text-3);
}

.chart-body {
  min-width: 0;
}
</style>

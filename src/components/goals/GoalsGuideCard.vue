<script setup lang="ts">
/**
 * 新建目标引导卡：替代孤立按钮，提供设定建议与模板入口。
 */
import { NButton } from 'naive-ui'
import { Lightbulb, Plus } from 'lucide-vue-next'
import type { Goal } from '@/api'

defineProps<{
  templates: { label: string; initial: Partial<Goal> }[]
}>()

const emit = defineEmits<{
  create: [initial?: Partial<Goal> | null]
}>()
</script>

<template>
  <section class="guide" aria-label="设定目标引导">
    <div class="guide-head">
      <Lightbulb :size="18" aria-hidden="true" />
      <h2 class="guide-title">怎么设定好目标？</h2>
    </div>
    <p class="guide-desc">
      建议目标要具体、可打卡：每周运动 ≥ 3 次、熬夜 ≤ 2 次。累积型越积越好，上限型越少越好。
    </p>
    <div class="guide-templates">
      <button
        v-for="tpl in templates"
        :key="tpl.label"
        type="button"
        class="guide-chip"
        @click="emit('create', tpl.initial)"
      >
        {{ tpl.label }}
      </button>
    </div>
    <div class="guide-actions">
      <NButton type="primary" @click="emit('create')">
        <template #icon><Plus :size="14" /></template>
        新建目标
      </NButton>
    </div>
  </section>
</template>

<style scoped>
.guide {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: var(--radius-md);
  border: 1px dashed color-mix(in srgb, var(--brand) 35%, var(--border-1));
  background:
    radial-gradient(100% 80% at 100% 0%, color-mix(in srgb, var(--brand) 10%, transparent), transparent 50%),
    var(--surface-1);
}

.guide-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--brand);
}

.guide-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-1);
}

.guide-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-2);
}

.guide-templates {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.guide-chip {
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 12px;
  font-family: var(--font-sans);
  cursor: pointer;
}

.guide-chip:hover {
  color: var(--text-1);
  border-color: var(--border-2);
}

.guide-actions {
  display: flex;
  justify-content: flex-start;
}
</style>

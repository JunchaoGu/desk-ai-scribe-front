<script setup lang="ts">
/**
 * 首页洞察窄条：取 getReportStats('7d') 的 insights 拼成一行人话。
 * 加载失败静默隐藏，不挡首屏。
 */
import { onMounted, ref } from 'vue'
import { TrendingUp } from 'lucide-vue-next'
import { api } from '@/api'

const text = ref<string | null>(null)
const visible = ref(false)

onMounted(async () => {
  try {
    const report = await api.getReportStats('7d')
    if (report.diagnosis?.summary) {
      text.value = report.diagnosis.summary
      visible.value = true
      return
    }
    const parts = report.insights.map((i) => i.text).filter(Boolean)
    if (parts.length === 0) return
    text.value = parts.slice(0, 3).join('；')
    visible.value = true
  } catch {
    visible.value = false
  }
})
</script>

<template>
  <aside v-if="visible && text" class="insight-preview" aria-label="洞察预览">
    <TrendingUp class="insight-icon" :size="16" aria-hidden="true" />
    <p class="insight-text">
      <span class="insight-label">洞察</span>
      {{ text }}
    </p>
  </aside>
</template>

<style scoped>
.insight-preview {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in srgb, var(--brand) 28%, var(--border-1));
  background: color-mix(in srgb, var(--brand) 8%, var(--surface-1));
}

.insight-icon {
  flex: none;
  margin-top: 2px;
  color: var(--brand);
}

.insight-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-2);
}

.insight-label {
  margin-right: 6px;
  font-weight: 600;
  color: var(--text-1);
}
</style>

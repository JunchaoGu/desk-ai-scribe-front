<script setup lang="ts">
/**
 * 保存成功弹窗（任务五·五）：单实例 NModal（由面板控制 show/result），
 * 再次保存时更新内容并重新打开，不叠加。
 * 弹窗内所有数字均来自 SaveResult（后端返回），前端不做任何计算；
 * 遮罩/Esc 可关闭，关闭后由父组件把焦点还给「保存」按钮。
 */
import { computed } from 'vue'
import dayjs from 'dayjs'
import { NButton, NModal } from 'naive-ui'
import { CheckCircle2, NotebookPen } from 'lucide-vue-next'
import type { HabitDef, SaveResult } from '@/api'
import ScoreRing from './ScoreRing.vue'

const props = defineProps<{
  show: boolean
  result: SaveResult | null
  habits: HabitDef[]
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  'open-day': [date: string]
  closed: []
}>()

const subtitle = computed(() => {
  const result = props.result
  if (!result) return ''
  return `第 ${result.saveCount} 次保存 · ${dayjs(result.savedAt).format('HH:mm')}`
})

const deductions = computed(() =>
  (props.result?.score.deductions ?? []).map((d) => ({
    ...d,
    label: props.habits.find((h) => h.id === d.habitId)?.name ?? '未知维度',
  })),
)

function close(): void {
  emit('update:show', false)
}

function openDay(): void {
  if (props.result) emit('open-day', props.result.score.date)
  close()
}
</script>

<template>
  <NModal
    :show="show"
    :mask-closable="true"
    :close-on-esc="true"
    @update:show="(v: boolean) => emit('update:show', v)"
    @after-leave="emit('closed')"
  >
    <div v-if="result" class="save-result-card">
      <header class="flex items-center gap-2">
        <CheckCircle2 class="text-success" :size="20" aria-hidden="true" />
        <h3 class="text-base font-semibold text-text-1">已保存 ✓</h3>
      </header>
      <p class="save-result-sub tabular-nums">{{ subtitle }}</p>

      <div class="flex items-center gap-4">
        <ScoreRing :score="result.score.total" :size="88" />
        <div class="min-w-0 flex-1">
          <p class="text-xs text-text-3">今日总分</p>
          <ul class="save-result-deductions">
            <li
              v-for="(d, index) in deductions"
              :key="index"
              class="save-result-deduction"
            >
              <span class="font-medium">{{ d.label }}</span>
              <span class="tabular-nums text-warning">{{ -d.points }}</span>
              <span class="text-text-3">：{{ d.reason }}</span>
            </li>
          </ul>
          <p v-if="result.score.total === null" class="text-xs text-text-3">
            评分尚未接入，已保存本次记录
          </p>
          <p v-else-if="deductions.length === 0" class="text-xs text-text-3">今天没有扣分项</p>
        </div>
      </div>

      <p v-if="result.feedback" class="save-result-feedback">{{ result.feedback }}</p>
      <p class="save-result-hint">输入内容已保留，你可以继续修改后再次保存</p>

      <footer class="flex justify-end gap-2">
        <NButton secondary @click="openDay">
          <template #icon><NotebookPen :size="15" /></template>
          查看今日记忆卡
        </NButton>
        <NButton type="primary" @click="close">继续编辑</NButton>
      </footer>
    </div>
  </NModal>
</template>

<style scoped>
.save-result-card {
  width: min(440px, calc(100vw - 48px));
  display: flex;
  flex-direction: column;
  gap: var(--space-gap);
  padding: var(--space-card);
  border: 1px solid var(--border-1);
  border-radius: var(--radius-lg);
  background: var(--surface-1);
  box-shadow: 0 12px 40px color-mix(in srgb, var(--bg-base) 60%, transparent);
}

.save-result-sub {
  color: var(--text-3);
  font-size: 12px;
}

.save-result-deductions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
  max-height: 120px;
  overflow-y: auto;
}

.save-result-deduction {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: 13px;
  color: var(--text-2);
}

.save-result-feedback {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--success) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--success) 30%, transparent);
  color: var(--text-2);
  font-size: 13px;
}

.save-result-hint {
  color: var(--text-3);
  font-size: 12px;
}
</style>

<script setup lang="ts">
/**
 * text 渲染器：单行文本输入，maxLength 超限禁止输入（原生属性控制）。
 * 清空输入 = 回到未记录（emit null）。
 */
import { NInput } from 'naive-ui'
import type { TextQuestion } from '@/api'
import './shared.css'

const props = defineProps<{
  question: TextQuestion
  value: string | null
  origin: 'user' | 'default'
}>()

const emit = defineEmits<{ update: [value: string | null] }>()

function onUpdate(text: string): void {
  emit('update', text === '' ? null : text)
}
</script>

<template>
  <div class="q-input-wrap q-input-wrap--text">
    <NInput
      class="flex-1"
      :value="value ?? ''"
      :placeholder="question.placeholder"
      :maxlength="question.maxLength"
      size="small"
      borderless
      :aria-label="question.prompt"
      @update:value="onUpdate"
    />
  </div>
</template>

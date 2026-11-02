<script setup lang="ts">
/**
 * number 渲染器：数字输入 + 步进按钮 + 单位；min/max/step 由题目契约提供。
 */
import { computed } from 'vue'
import { NInputNumber } from 'naive-ui'
import type { NumberQuestion } from '@/api'
import './shared.css'

const props = defineProps<{
  question: NumberQuestion
  value: number | null
  origin: 'user' | 'default'
}>()

const emit = defineEmits<{ update: [value: number | null] }>()

const step = computed(() => props.question.step ?? 1)
</script>

<template>
  <div class="q-input-wrap">
    <NInputNumber
      class="min-w-0 flex-1"
      :value="value"
      :min="question.min"
      :max="question.max"
      :step="step"
      :placeholder="question.placeholder"
      :show-button="true"
      borderless
      size="small"
      :aria-label="question.prompt"
      @update:value="(v) => emit('update', v)"
    />
    <span v-if="question.unit" class="q-unit">{{ question.unit }}</span>
  </div>
</template>

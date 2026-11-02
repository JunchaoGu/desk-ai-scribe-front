<script setup lang="ts">
/**
 * 题型渲染器分发（kind → 组件）。
 * 统一负责题目外壳：图标（lucide 映射，未知图标名回退默认图标）、prompt、hint、
 * 「仅记录」小标（无 habitId，tooltip：此题不参与评分）与「选填」小标（number/text）。
 * 输入本体按 kind 分发到 questions/ 下的渲染器组件。
 */
import { computed } from 'vue'
import { NTooltip } from 'naive-ui'
import type { AnswerValue, Question } from '@/api'
import { resolveIcon } from '@/lib/lucideMap'
import SingleChoiceQuestion from './questions/SingleChoiceQuestion.vue'
import MultiChoiceQuestion from './questions/MultiChoiceQuestion.vue'
import NumberQuestion from './questions/NumberQuestion.vue'
import TextQuestion from './questions/TextQuestion.vue'
import UnsupportedQuestion from './questions/UnsupportedQuestion.vue'

const props = defineProps<{
  question: Question
  value: AnswerValue | null
  origin: 'user' | 'default'
}>()

const emit = defineEmits<{ update: [value: AnswerValue | null] }>()

const iconComponent = computed(() => resolveIcon(props.question.icon))

const stringValue = computed(() => (typeof props.value === 'string' ? props.value : null))
const arrayValue = computed(() => (Array.isArray(props.value) ? props.value : null))
const numberValue = computed(() => (typeof props.value === 'number' ? props.value : null))
</script>

<template>
  <div class="q-item">
    <div class="q-head">
      <component
        :is="iconComponent"
        v-if="iconComponent"
        class="q-icon"
        :size="16"
        aria-hidden="true"
      />
      <span class="q-prompt">{{ question.prompt }}</span>
      <NTooltip v-if="!question.habitId && question.kind !== 'unsupported'" trigger="hover">
        <template #trigger>
          <span class="q-badge">仅记录</span>
        </template>
        此题不参与评分
      </NTooltip>
      <span v-else-if="question.kind === 'number' || question.kind === 'text'" class="q-badge"
        >选填</span
      >
      <span v-if="question.hint" class="q-hint">{{ question.hint }}</span>
    </div>

    <SingleChoiceQuestion
      v-if="question.kind === 'single_choice'"
      :question="question"
      :value="stringValue"
      :origin="origin"
      @update="(v) => emit('update', v)"
    />
    <MultiChoiceQuestion
      v-else-if="question.kind === 'multi_choice'"
      :question="question"
      :value="arrayValue"
      :origin="origin"
      @update="(v) => emit('update', v)"
    />
    <NumberQuestion
      v-else-if="question.kind === 'number'"
      :question="question"
      :value="numberValue"
      :origin="origin"
      @update="(v) => emit('update', v)"
    />
    <TextQuestion
      v-else-if="question.kind === 'text'"
      :question="question"
      :value="stringValue"
      :origin="origin"
      @update="(v) => emit('update', v)"
    />
    <UnsupportedQuestion v-else :question="question" />
  </div>
</template>

<style scoped>
.q-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.q-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.q-icon {
  color: var(--text-3);
  flex: none;
}

.q-prompt {
  color: var(--text-1);
  font-size: 14px;
  font-weight: 500;
}

.q-hint {
  color: var(--text-3);
  font-size: 12px;
}

.q-badge {
  font-size: 11px;
  line-height: 1.5;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-1);
  color: var(--text-3);
}
</style>

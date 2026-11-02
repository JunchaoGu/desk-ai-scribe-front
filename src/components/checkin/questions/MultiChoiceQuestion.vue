<script setup lang="ts">
/**
 * multi_choice 渲染器：多选胶囊，可全部取消（全部取消后 emit null = 未记录）。
 * role=group + role=checkbox，方向键只移动焦点（勾选切换交给 Space/Enter/点击）。
 */
import { ref } from 'vue'
import type { MultiChoiceQuestion } from '@/api'
import './shared.css'

const props = defineProps<{
  question: MultiChoiceQuestion
  value: string[] | null
  origin: 'user' | 'default'
}>()

const emit = defineEmits<{ update: [value: string[] | null] }>()

const optionEls = ref<(HTMLElement | null)[]>([])

function setOptionRef(index: number): (el: unknown) => void {
  return (el) => {
    optionEls.value[index] = el as HTMLElement | null
  }
}

function toggle(optionValue: string): void {
  const current = props.value ?? []
  const next = current.includes(optionValue)
    ? current.filter((v) => v !== optionValue)
    : [...current, optionValue]
  emit('update', next.length > 0 ? next : null)
}

function onKeydown(event: KeyboardEvent, index: number): void {
  const count = props.question.options.length
  let next: number | null = null
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % count
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + count) % count
  else return
  event.preventDefault()
  optionEls.value[next]?.focus()
}
</script>

<template>
  <div class="flex flex-wrap gap-2" role="group" :aria-label="question.prompt">
    <button
      v-for="(option, index) in question.options"
      :key="option.value"
      type="button"
      role="checkbox"
      :aria-checked="(value ?? []).includes(option.value)"
      :ref="setOptionRef(index)"
      class="q-option"
      :class="[
        `q-option--${option.tone ?? 'neutral'}`,
        {
          'is-selected': (value ?? []).includes(option.value),
          'is-default': (value ?? []).includes(option.value) && origin === 'default',
        },
      ]"
      @click="toggle(option.value)"
      @keydown="onKeydown($event, index)"
    >
      <span v-if="option.emoji" aria-hidden="true">{{ option.emoji }}</span>
      <span>{{ option.label }}</span>
      <span
        v-if="(value ?? []).includes(option.value) && origin === 'default'"
        class="q-default-tag"
        >默认</span
      >
    </button>
  </div>
</template>

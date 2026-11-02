<script setup lang="ts">
/**
 * single_choice 渲染器：大号胶囊选项。
 * - 再次点击已选中项 = 取消选择（回到未记录，emit null）；
 * - role=radiogroup + role=radio，方向键在选项间移动并选中（原生 radio 行为）；
 * - origin='default' 的预选显示虚线描边 + 「默认」小标。
 */
import { ref } from 'vue'
import type { SingleChoiceQuestion } from '@/api'
import './shared.css'

const props = defineProps<{
  question: SingleChoiceQuestion
  value: string | null
  origin: 'user' | 'default'
}>()

const emit = defineEmits<{ update: [value: string | null] }>()

const optionEls = ref<(HTMLElement | null)[]>([])

function setOptionRef(index: number): (el: unknown) => void {
  return (el) => {
    optionEls.value[index] = el as HTMLElement | null
  }
}

function toggle(optionValue: string): void {
  emit('update', props.value === optionValue ? null : optionValue)
}

function onKeydown(event: KeyboardEvent, index: number): void {
  const count = props.question.options.length
  let next: number | null = null
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % count
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + count) % count
  else return
  event.preventDefault()
  const option = props.question.options[next]
  if (option) {
    optionEls.value[next]?.focus()
    emit('update', option.value)
  }
}
</script>

<template>
  <div class="flex flex-wrap gap-2" role="radiogroup" :aria-label="question.prompt">
    <button
      v-for="(option, index) in question.options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="value === option.value"
      :ref="setOptionRef(index)"
      class="q-option"
      :class="[
        `q-option--${option.tone ?? 'neutral'}`,
        {
          'is-selected': value === option.value,
          'is-default': value === option.value && origin === 'default',
        },
      ]"
      @click="toggle(option.value)"
      @keydown="onKeydown($event, index)"
    >
      <span v-if="option.emoji" aria-hidden="true">{{ option.emoji }}</span>
      <span>{{ option.label }}</span>
      <span v-if="value === option.value && origin === 'default'" class="q-default-tag">默认</span>
    </button>
  </div>
</template>

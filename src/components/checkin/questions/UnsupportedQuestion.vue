<script setup lang="ts">
/**
 * unsupported 渲染器：zod 校验失败/未知题型的降级形态（弱化行，不提供输入）。
 */
import type { UnsupportedQuestion } from '@/api'
import './shared.css'

defineProps<{ question: UnsupportedQuestion }>()
</script>

<template>
  <p class="q-unsupported">
    该题型暂不支持在本机展示{{ question.rawKind ? `（${question.rawKind}）` : '' }}
  </p>
</template>

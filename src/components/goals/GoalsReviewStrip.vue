<script setup lang="ts">
/**
 * 上一周期对照条：用 progress.prevCurrent 拼回顾文案。
 */
import { computed } from 'vue'
import { History } from 'lucide-vue-next'
import type { Goal, GoalProgress } from '@/api'
import { buildPrevReview, prevPeriodLabel } from '@/utils/goalPresentation'

const props = defineProps<{
  period: Goal['period']
  items: { goal: Goal; progress: GoalProgress }[]
}>()

const review = computed(() => buildPrevReview(props.items, props.period))
</script>

<template>
  <section v-if="review" class="review" aria-label="上周期回顾">
    <div class="review-head">
      <History :size="16" aria-hidden="true" />
      <h2 class="review-title">{{ prevPeriodLabel(period) }}回顾</h2>
      <span class="review-score tabular-nums">
        达成 {{ review.achieved }}/{{ review.total }}
      </span>
    </div>
    <p class="review-lines">{{ review.lines.join('，') }}</p>
    <p v-if="review.compareLine" class="review-compare">{{ review.compareLine }}</p>
  </section>
</template>

<style scoped>
.review {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-1);
  background: var(--surface-1);
}

.review-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--brand);
}

.review-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-1);
}

.review-score {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-2);
}

.review-lines {
  margin: 0;
  font-size: 13px;
  color: var(--text-2);
}

.review-compare {
  margin: 0;
  font-size: 13px;
  color: var(--text-1);
}
</style>

<script setup lang="ts">
/**
 * 目标页战况 Banner：一句话结论 + 风险提醒 + 小指标。
 * 文案由 utils/goalPresentation.buildBattleSummary 从已有 progress 聚合。
 */
import { computed } from 'vue'
import { AlertTriangle, CheckCircle2, Crosshair, Gauge, ShieldAlert } from 'lucide-vue-next'
import type { Goal, GoalProgress } from '@/api'
import { buildBattleSummary, periodLabel } from '@/utils/goalPresentation'
import type { GoalScope } from '@/utils/goalPresentation'

const props = withDefaults(
  defineProps<{
    period?: GoalScope
    items: { goal: Goal; progress: GoalProgress }[]
  }>(),
  { period: 'all' },
)

const summary = computed(() => buildBattleSummary(props.items, props.period))

const toneIcon = computed(() => {
  if (summary.value.tone === 'success') return CheckCircle2
  if (summary.value.tone === 'partial') return Crosshair
  if (summary.value.tone === 'danger') return AlertTriangle
  return Gauge
})
</script>

<template>
  <section class="battle" :class="`battle--${summary.tone}`" aria-label="目标战况">
    <div class="battle-top">
      <component :is="toneIcon" class="battle-icon" :size="22" aria-hidden="true" />
      <div class="battle-copy">
        <p class="battle-kicker">
          {{ periodLabel(period) }}目标战况：
          <strong class="tabular-nums">{{ summary.achieved }}/{{ summary.total }}</strong>
          达成｜完成率
          <strong class="tabular-nums">{{ summary.rate }}%</strong>
        </p>
        <p class="battle-headline">{{ summary.headline }}</p>
        <p v-if="summary.riskLine" class="battle-risk">
          <ShieldAlert :size="14" aria-hidden="true" />
          <span>{{ summary.riskLine }}</span>
        </p>
      </div>
    </div>

    <div v-if="summary.total > 0" class="battle-metrics">
      <div class="metric">
        <span class="metric-value tabular-nums">{{ summary.rate }}%</span>
        <span class="metric-label">完成率</span>
      </div>
      <div class="metric">
        <span class="metric-value tabular-nums">{{ summary.overLimitCount }}</span>
        <span class="metric-label">超限目标</span>
      </div>
      <div class="metric">
        <span class="metric-value tabular-nums">{{ summary.behindCount }}</span>
        <span class="metric-label">落后目标</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.battle {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 18px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-1);
}

.battle--success {
  background:
    radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--success) 18%, transparent), transparent 55%),
    var(--surface-1);
  border-color: color-mix(in srgb, var(--success) 35%, var(--border-1));
}

.battle--partial {
  background:
    radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--brand) 16%, transparent), transparent 55%),
    var(--surface-1);
  border-color: color-mix(in srgb, var(--brand) 30%, var(--border-1));
}

.battle--danger {
  background:
    radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--error) 18%, transparent), transparent 55%),
    var(--surface-1);
  border-color: color-mix(in srgb, var(--error) 40%, var(--border-1));
}

.battle--empty {
  background: var(--surface-1);
}

.battle-top {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.battle-icon {
  flex: none;
  margin-top: 2px;
  color: var(--text-1);
}

.battle--danger .battle-icon {
  color: var(--error);
}

.battle--success .battle-icon {
  color: var(--success);
}

.battle--partial .battle-icon {
  color: var(--brand);
}

.battle-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.battle-kicker {
  margin: 0;
  font-size: 13px;
  color: var(--text-2);
}

.battle-headline {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--text-1);
}

.battle-risk {
  display: inline-flex;
  align-items: flex-start;
  gap: 6px;
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--error);
}

.battle-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--surface-2) 88%, transparent);
  border: 1px solid var(--border-1);
}

.metric-value {
  font-size: 1.15rem;
  font-weight: 600;
  color: var(--text-1);
}

.metric-label {
  font-size: 12px;
  color: var(--text-3);
}
</style>

<script setup lang="ts">
/**
 * 总分环：conic-gradient 圆环 + 中心数字。
 * 只展示传入的分数（来自接口），null（未记录/未保存）显示 "—"，不做任何计算。
 */
import { computed } from 'vue'

const props = withDefaults(defineProps<{ score: number | null; size?: number }>(), {
  size: 72,
})

const pct = computed(() => {
  const s = props.score
  if (s === null) return 0
  return Math.max(0, Math.min(100, s))
})

const ringStyle = computed<Record<string, string>>(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  '--ring-pct': String(pct.value),
}))

const numStyle = computed<Record<string, string>>(() => ({
  fontSize: `${Math.round(props.size * 0.28)}px`,
}))
</script>

<template>
  <div
    class="score-ring"
    :class="{ 'is-empty': score === null }"
    :style="ringStyle"
    role="img"
    :aria-label="`今日总分：${score === null ? '未记录' : `${score} 分`}`"
  >
    <span class="score-ring-num tabular-nums" :style="numStyle">{{
      score === null ? '—' : score
    }}</span>
  </div>
</template>

<style scoped>
.score-ring {
  position: relative;
  flex: none;
  border-radius: var(--radius-full);
  background: conic-gradient(var(--brand) calc(var(--ring-pct) * 1%), var(--surface-3) 0);
  display: grid;
  place-items: center;
}

.score-ring::before {
  content: '';
  position: absolute;
  inset: 6px;
  border-radius: var(--radius-full);
  background: var(--surface-1);
}

.score-ring.is-empty {
  background: var(--surface-3);
}

.score-ring-num {
  position: relative;
  color: var(--text-1);
  font-weight: 700;
  line-height: 1;
}

.score-ring.is-empty .score-ring-num {
  color: var(--text-3);
  font-weight: 500;
}
</style>

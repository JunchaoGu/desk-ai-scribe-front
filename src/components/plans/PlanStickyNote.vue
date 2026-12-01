<script setup lang="ts">
/**
 * 今日规划便签：一张自由书写的便签（仅随手记）。
 * 只负责编辑体验与展示状态；保存动作由父页面调用 api，组件不直接读写数据。
 */
import { computed } from 'vue'
import dayjs from 'dayjs'
import { NButton } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import type { DailyPlan } from '@/api'

const plan = defineModel<DailyPlan>('plan', { required: true })

withDefaults(
  defineProps<{
    /** 与最近一次保存/载入的内容相比是否有修改 */
    dirty?: boolean
    saving?: boolean
    /** 保存失败信息 */
    error?: string | null
    /** 历史便签只读 */
    readonly?: boolean
  }>(),
  { dirty: false, saving: false, error: null, readonly: false },
)

const emit = defineEmits<{ save: []; back: [] }>()

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

const dateLabel = computed(() => dayjs(plan.value.date).format('M月D日'))
const weekdayLabel = computed(() => WEEKDAYS[dayjs(plan.value.date).day()])

const note = computed({
  get: () => plan.value.note,
  set: (value: string) => {
    plan.value = { ...plan.value, note: value }
  },
})

const savedLabel = computed(() =>
  plan.value.updatedAt === '' ? null : dayjs(plan.value.updatedAt).format('HH:mm'),
)
</script>

<template>
  <article class="sticky-note" aria-label="今日规划便签">
    <header class="note-head">
      <div class="note-date-wrap">
        <span class="note-date">{{ dateLabel }}</span>
        <span class="note-weekday">{{ weekdayLabel }}</span>
      </div>
      <span class="note-badge">{{ readonly ? '历史便签' : '今日便签' }}</span>
    </header>

    <div class="note-field">
      <div class="note-field-head">
        <label v-if="!readonly" class="note-label" for="plan-note">随手记</label>
        <span v-else class="note-label">随手记</span>
        <span class="note-hint">{{ readonly ? '只读' : '想到什么写什么' }}</span>
      </div>
      <textarea
        v-if="!readonly"
        id="plan-note"
        v-model="note"
        class="note-textarea"
        rows="12"
        placeholder="今天的计划、想法、提醒……都写在这里"
      />
      <div
        v-else
        class="note-readonly"
        :class="{ 'is-empty': plan.note.trim() === '' }"
      >{{ plan.note.trim() === '' ? '（空白便签）' : plan.note }}</div>
    </div>

    <footer class="note-foot">
      <template v-if="readonly">
        <p class="note-status">保存于 {{ savedLabel ?? '—' }} · 只读</p>
        <NButton @click="emit('back')">
          <template #icon><ArrowLeft :size="14" /></template>
          回到今天
        </NButton>
      </template>
      <template v-else>
        <p
          class="note-status"
          :class="{ 'is-error': error !== null }"
          :role="error !== null ? 'alert' : 'status'"
          aria-live="polite"
        >
          <template v-if="saving">正在保存…</template>
          <template v-else-if="error !== null">{{ error }}</template>
          <template v-else-if="dirty">有未保存的修改</template>
          <template v-else-if="savedLabel !== null">已保存 · {{ savedLabel }}</template>
          <template v-else>尚未保存</template>
        </p>
        <NButton
          :type="dirty ? 'primary' : 'default'"
          :loading="saving"
          :disabled="!dirty || saving"
          @click="emit('save')"
        >
          保存便签
        </NButton>
      </template>
    </footer>
  </article>
</template>

<style scoped>
.sticky-note {
  --note-line: color-mix(in srgb, var(--border-1) 70%, transparent);

  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  min-height: 460px;
  padding: 22px 26px 20px;
  overflow: hidden;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-lg);
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--warning) 5%, var(--surface-1)) 0,
    var(--surface-1) 200px
  );
  color: var(--text-1);
}

/* 日期左侧的暖色标记，保留便签识别度但不做厚重装饰 */
.note-date-wrap::before {
  content: '';
  flex: none;
  width: 3px;
  height: 16px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--warning) 80%, transparent);
}

.note-head {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border-1);
}

.note-date-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.note-date {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-1);
}

.note-weekday {
  font-size: 12px;
  color: var(--text-3);
}

.note-badge {
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--surface-2);
  color: var(--text-3);
  font-size: 11px;
}

.note-field {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
}

.note-field-head {
  display: flex;
  flex: none;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.note-label {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.note-hint {
  font-size: 11px;
  color: var(--text-3);
}

.note-textarea,
.note-readonly {
  display: block;
  flex: 1;
  width: 100%;
  min-height: 280px;
  padding: 1px 0;
  overflow-y: auto;
  border: 0;
  background-color: transparent;
  background-image: repeating-linear-gradient(
    to bottom,
    transparent 0,
    transparent 29px,
    var(--note-line) 29px,
    var(--note-line) 30px
  );
  background-attachment: local;
  color: var(--text-1);
  font-family: var(--font-sans);
  font-size: 15px;
  line-height: 30px;
}

.note-textarea {
  resize: none;
}

.note-textarea::placeholder {
  color: var(--text-3);
}

.note-readonly {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.note-readonly.is-empty {
  color: var(--text-3);
}

.note-foot {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border-1);
}

.note-status {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
}

.note-status.is-error {
  color: var(--error);
}
</style>

<script setup lang="ts">
/**
 * 目标表单抽屉：新建（可带模板初值）/ 编辑 / 删除（二次确认）。
 * 保存调用 goals store（内部走 api.saveGoal 并刷新列表）；删除调用 api.deleteGoal。
 */
import { computed, reactive, ref, watch } from 'vue'
import {
  NButton,
  NDrawer,
  NDrawerContent,
  NInput,
  NInputNumber,
  NPopconfirm,
  NSelect,
  useMessage,
} from 'naive-ui'
import { Trash2 } from 'lucide-vue-next'
import type { Goal, GoalMetric, HabitDef } from '@/api'
import { useGoalsStore } from '@/stores/goals'

const props = defineProps<{
  show: boolean
  /** 编辑中的目标；null = 新建 */
  goal: Goal | null
  /** 新建时的模板初值（如「从模板添加」） */
  initial?: Partial<Goal> | null
  habits: HabitDef[]
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  saved: []
  deleted: []
}>()

const message = useMessage()
const goalsStore = useGoalsStore()

/** 窄屏（如 390px）下抽屉不超出视口 */
const drawerWidth = computed(() =>
  typeof window === 'undefined' ? 420 : Math.min(420, window.innerWidth),
)

const PERIOD_OPTIONS: { label: string; value: Goal['period'] }[] = [
  { label: '本周', value: 'week' },
  { label: '本月', value: 'month' },
  { label: '本年', value: 'year' },
]

const METRIC_OPTIONS: { label: string; value: GoalMetric }[] = [
  { label: '打卡次数', value: 'count' },
  { label: '累计数值', value: 'sum' },
  { label: '平均分', value: 'avg' },
  { label: '连续天数', value: 'streak' },
  { label: '次数上限', value: 'limit' },
]

const OP_OPTIONS: { label: string; value: Goal['op'] }[] = [
  { label: '≥ 至少', value: 'gte' },
  { label: '≤ 不超过', value: 'lte' },
]

const habitOptions = () =>
  props.habits.map((h) => ({ label: h.name, value: h.id }))

const title = ref('')
const period = ref<Goal['period']>('week')
const habitId = ref<string | null>(null)
const metric = ref<GoalMetric>('count')
const op = ref<'gte' | 'lte'>('gte')
const target = ref<number | null>(null)
const saving = ref(false)

const errors = reactive<{ title?: string; target?: string }>({})

function resetForm(): void {
  const base = props.goal ?? props.initial ?? null
  title.value = base?.title ?? ''
  period.value = base?.period ?? 'week'
  habitId.value = base?.habitId ?? null
  metric.value = base?.metric ?? 'count'
  op.value = base?.op ?? 'gte'
  target.value = base?.target ?? null
  errors.title = undefined
  errors.target = undefined
}

watch(
  () => props.show,
  (visible) => {
    if (visible) resetForm()
  },
)

function validate(): boolean {
  errors.title = title.value.trim() ? undefined : '请输入目标标题'
  errors.target = target.value !== null && target.value > 0 ? undefined : '请输入大于 0 的目标值'
  return !errors.title && !errors.target
}

async function submit(): Promise<void> {
  if (!validate() || saving.value) return
  saving.value = true
  const goal: Goal = {
    id: props.goal?.id ?? `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: title.value.trim(),
    period: period.value,
    habitId: habitId.value ?? undefined,
    metric: metric.value,
    op: op.value,
    target: target.value ?? 0,
    source: props.goal?.source ?? 'manual',
  }
  const saved = await goalsStore.save(goal)
  saving.value = false
  if (saved) {
    emit('update:show', false)
    emit('saved')
  } else {
    message.error(goalsStore.error ?? '保存失败，请重试')
  }
}

async function removeGoal(): Promise<void> {
  if (!props.goal || saving.value) return
  saving.value = true
  await goalsStore.remove(props.goal.id)
  saving.value = false
  if (goalsStore.error) {
    message.error(goalsStore.error)
  } else {
    emit('update:show', false)
    emit('deleted')
  }
}

function closeDrawer(): void {
  emit('update:show', false)
}
</script>

<template>
  <NDrawer :show="show" :width="drawerWidth" placement="right" @update:show="(v) => !v && closeDrawer()">
    <NDrawerContent
      :title="goal ? '编辑目标' : '新建目标'"
      closable
      @close="closeDrawer"
    >
      <div class="flex flex-col gap-4 p-4">
        <div class="flex flex-col gap-1">
          <label class="goal-form-label" for="goal-title">标题</label>
          <NInput
            id="goal-title"
            v-model:value="title"
            placeholder="如：每周运动至少 4 次"
            :status="errors.title ? 'error' : undefined"
            maxlength="40"
            show-count
            @keyup.enter="submit"
          />
          <span v-if="errors.title" class="text-xs text-error">{{ errors.title }}</span>
        </div>

        <div class="flex flex-col gap-1">
          <label class="goal-form-label">周期</label>
          <NSelect v-model:value="period" :options="PERIOD_OPTIONS" />
        </div>

        <div class="flex flex-col gap-1">
          <label class="goal-form-label">关联习惯（可选）</label>
          <NSelect
            v-model:value="habitId"
            :options="habitOptions()"
            clearable
            placeholder="不关联（全局统计）"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="goal-form-label">指标类型</label>
            <NSelect v-model:value="metric" :options="METRIC_OPTIONS" />
          </div>
          <div class="flex flex-col gap-1">
            <label class="goal-form-label">比较符</label>
            <NSelect v-model:value="op" :options="OP_OPTIONS" />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label class="goal-form-label" for="goal-target">目标值</label>
          <NInputNumber
            id="goal-target"
            v-model:value="target"
            :min="0"
            :status="errors.target ? 'error' : undefined"
            placeholder="如：4"
            class="w-full"
          />
          <span v-if="errors.target" class="text-xs text-error">{{ errors.target }}</span>
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-between">
          <NPopconfirm
            v-if="goal"
            positive-text="确认删除"
            negative-text="取消"
            @positive-click="removeGoal"
          >
            <template #trigger>
              <NButton quaternary type="error" size="small" :disabled="saving">
                <template #icon><Trash2 :size="14" /></template>
                删除目标
              </NButton>
            </template>
            删除后无法恢复，确定删除「{{ goal.title }}」？
          </NPopconfirm>
          <span v-else aria-hidden="true" />
          <NButton type="primary" size="small" :loading="saving" @click="submit">
            {{ goal ? '保存修改' : '创建目标' }}
          </NButton>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.goal-form-label {
  font-size: 12px;
  color: var(--text-2);
}
</style>

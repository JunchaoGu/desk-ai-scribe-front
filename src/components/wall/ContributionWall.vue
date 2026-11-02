<script setup lang="ts">
/**
 * 打卡墙（GitHub 贡献墙风格，CSS Grid 自绘，禁止 ECharts）。
 *
 * - 周 = 列：周一起始；范围 year / 12w / 30d；
 * - 标记：历史最长连续描边、里程碑、中断点（utils/wallMarkers）；
 * - 趋势线：可见窗口每日总分 SVG sparkline；
 * - 气泡：日期 + 总分 + 睡眠/运动/学习维度分；
 * - 点亮动画：监听 checkin store 保存成功事件。
 */
import { computed, onMounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { Flag, Star, TriangleAlert } from 'lucide-vue-next'
import { NButton, NButtonGroup, NSelect } from 'naive-ui'
import type { DailyLog, DailyScore } from '@/api'
import { DATE_FORMAT, addDays, getWeekStart, getWeekday, todayStr } from '@/lib/date'
import { useCheckinStore } from '@/stores/checkin'
import { useHabitsStore } from '@/stores/habits'
import { useWallStore } from '@/stores/wall'
import { getWallLevel } from '@/utils/wallScale'
import type { WallLevel } from '@/utils/wallScale'
import { computeWallMarkers, inBestStreak } from '@/utils/wallMarkers'
import type { WallMarkers } from '@/utils/wallMarkers'

const props = withDefaults(defineProps<{ year?: number }>(), { year: 2026 })
const emit = defineEmits<{ select: [date: string] }>()

const wallStore = useWallStore()
const habitsStore = useHabitsStore()
const checkinStore = useCheckinStore()

const MAKEUP_DAYS = 3
const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const
const CORE_HABITS = [
  { id: 'sleep', label: '睡眠' },
  { id: 'exercise', label: '运动' },
  { id: 'study', label: '学习' },
] as const

type WallRange = 'year' | '12w' | '30d'

const today = todayStr()
const range = ref<WallRange>('year')
const dimension = ref<string>('total')

interface WallCell {
  date: string
  col: number
  row: number
  inYear: boolean
  isFuture: boolean
  isToday: boolean
  score: DailyScore | null
  log: DailyLog | null
  level: WallLevel
  display: number | null
  interactive: boolean
  selectable: boolean
  inBest: boolean
  isMilestone: boolean
  isBreak: boolean
}

function totalCols(): number {
  if (range.value === '30d') return 5
  if (range.value === '12w') return 12
  return 53
}

function gridStart(): string {
  if (range.value === 'year') return getWeekStart(`${props.year}-01-01`)
  return getWeekStart(addDays(today, -7 * (totalCols() - 1)))
}

const hasLoaded = ref(false)

async function loadData(): Promise<void> {
  await Promise.all([wallStore.load(props.year), habitsStore.load()])
  hasLoaded.value = true
}

onMounted(() => {
  void loadData()
})

const noData = computed(
  () =>
    hasLoaded.value && !wallStore.isLoading && !wallStore.error && wallStore.scores.length === 0,
)
const showError = computed(() => !hasLoaded.value && wallStore.error !== null)

const recordedDates = computed(() =>
  wallStore.logs
    .filter((l) => !l.isVacation && Object.values(l.answers).some((a) => a.value !== null))
    .map((l) => l.date),
)

const markers = computed<WallMarkers>(() => {
  const start = `${props.year}-01-01`
  const end = today < `${props.year}-12-31` ? today : `${props.year}-12-31`
  return computeWallMarkers(recordedDates.value, start, end, 3)
})

const milestoneSet = computed(() => new Set(markers.value.milestones.map((m) => m.date)))
const breakSet = computed(() => new Set(markers.value.breaks))

const dimensionOptions = computed(() => [
  { label: '总分', value: 'total' },
  ...habitsStore.items.map((h) => ({ label: h.name, value: h.id })),
])

const cells = computed<WallCell[]>(() => {
  const start = gridStart()
  const scores = new Map(wallStore.scores.map((s) => [s.date, s]))
  const logs = new Map(wallStore.logs.map((l) => [l.date, l]))
  const makeupFrom = addDays(today, -MAKEUP_DAYS)
  const best = markers.value.bestStreak
  const list: WallCell[] = []
  for (let col = 0; col < totalCols(); col++) {
    for (let row = 0; row < 7; row++) {
      const date = addDays(start, col * 7 + row)
      const inYear = date >= `${props.year}-01-01` && date <= `${props.year}-12-31`
      const score = scores.get(date) ?? null
      const log = logs.get(date) ?? null
      const isFuture = date > today
      const display =
        dimension.value === 'total'
          ? (score?.total ?? null)
          : (score?.byHabit[dimension.value] ?? null)
      list.push({
        date,
        col,
        row,
        inYear,
        isFuture,
        isToday: date === today,
        score,
        log,
        level: getWallLevel(display),
        display,
        interactive: inYear && !isFuture,
        selectable:
          inYear && !isFuture && (log !== null || (date >= makeupFrom && date <= today)),
        inBest: inYear && !isFuture && inBestStreak(date, best),
        isMilestone: milestoneSet.value.has(date),
        isBreak: breakSet.value.has(date),
      })
    }
  }
  return list
})

const skeletonCount = computed(() => totalCols() * 7)

const monthLabels = computed(() => {
  const start = gridStart()
  const end = addDays(start, totalCols() * 7 - 1)
  const startDay = dayjs(start)
  const endDay = dayjs(end)
  const labels: { text: string; col: number }[] = []
  let m = startDay.startOf('month')
  while (m.isBefore(endDay, 'month') || m.isSame(endDay, 'month')) {
    const firstOfMonth = m.format(DATE_FORMAT)
    if (firstOfMonth >= start) {
      const col = Math.floor(dayjs(firstOfMonth).diff(dayjs(start), 'day') / 7)
      labels.push({ text: m.format('M月'), col })
    } else if (labels.length === 0) {
      labels.push({ text: m.format('M月'), col: 0 })
    }
    m = m.add(1, 'month')
  }
  return labels
})

/** 可见窗口每日总分序列，供趋势线使用（含 null 断点） */
const trendSeries = computed(() => {
  const start = gridStart()
  const end = addDays(start, totalCols() * 7 - 1)
  const scores = new Map(wallStore.scores.map((s) => [s.date, s.total]))
  const points: { date: string; score: number | null }[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (d > today) break
    if (d < `${props.year}-01-01` || d > `${props.year}-12-31`) {
      points.push({ date: d, score: null })
      continue
    }
    points.push({ date: d, score: scores.get(d) ?? null })
  }
  return points
})

const trendPath = computed(() => {
  const series = trendSeries.value
  const values = series.map((p) => p.score).filter((v): v is number => v !== null)
  if (values.length < 2) return ''
  const w = 100
  const h = 28
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(1, max - min)
  const n = series.length
  let d = ''
  let drawing = false
  series.forEach((p, i) => {
    const x = n <= 1 ? 0 : (i / (n - 1)) * w
    if (p.score === null) {
      drawing = false
      return
    }
    const y = h - ((p.score - min) / span) * (h - 2) - 1
    if (!drawing) {
      d += `M ${x.toFixed(2)} ${y.toFixed(2)} `
      drawing = true
    } else {
      d += `L ${x.toFixed(2)} ${y.toFixed(2)} `
    }
  })
  return d.trim()
})

const cellEls = new Map<string, HTMLElement>()

function setCellRef(el: unknown, date: string): void {
  if (el instanceof HTMLElement) cellEls.set(date, el)
  else cellEls.delete(date)
}

const cellByPos = computed(() => {
  const map = new Map<string, WallCell>()
  for (const cell of cells.value) map.set(`${cell.col}-${cell.row}`, cell)
  return map
})

function cellClasses(cell: WallCell): Record<string, boolean> {
  return {
    'wall-cell': true,
    'wall-cell--empty': cell.level === 0,
    'wall-cell--l1': cell.level === 1,
    'wall-cell--l2': cell.level === 2,
    'wall-cell--l3': cell.level === 3,
    'wall-cell--l4': cell.level === 4,
    'wall-cell--vacation': cell.log?.isVacation === true,
    'wall-cell--today': cell.isToday,
    'wall-cell--future': cell.isFuture,
    'wall-cell--placeholder': !cell.inYear,
    'wall-cell--selectable': cell.selectable,
    'wall-cell--best': cell.inBest,
    'wall-cell--break': cell.isBreak,
  }
}

function scoreTextOf(cell: WallCell): string {
  if (cell.log?.isVacation) return '休假'
  if (cell.display === null) return '未记录'
  if (dimension.value === 'total') return `总分 ${cell.display}`
  const habit = habitsStore.items.find((h) => h.id === dimension.value)
  return `${habit?.name ?? dimension.value} ${cell.display}`
}

function habitLinesOf(cell: WallCell): string[] {
  if (!cell.score) return []
  return CORE_HABITS.map(({ id, label }) => {
    const v = cell.score!.byHabit[id]
    return `${label} ${v === null || v === undefined ? '—' : v}`
  })
}

function ariaLabelOf(cell: WallCell): string {
  if (!cell.inYear) return ''
  if (cell.isFuture) return `${cell.date} 未来`
  return `${cell.date} ${WEEKDAY_NAMES[getWeekday(cell.date) - 1]} ${scoreTextOf(cell)}`
}

function onClick(cell: WallCell): void {
  if (!cell.selectable) return
  hideTooltip()
  emit('select', cell.date)
}

function moveFocus(from: WallCell, dCol: number, dRow: number): void {
  let col = from.col + dCol
  let row = from.row + dRow
  while (col >= 0 && col < totalCols() && row >= 0 && row <= 6) {
    const target = cellByPos.value.get(`${col}-${row}`)
    if (target?.interactive) {
      cellEls.get(target.date)?.focus()
      return
    }
    col += dCol
    row += dRow
  }
}

function onKeydown(cell: WallCell, event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    if (cell.selectable) emit('select', cell.date)
    return
  }
  const dCol = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
  const dRow = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
  if (dCol !== 0 || dRow !== 0) {
    event.preventDefault()
    moveFocus(cell, dCol, dRow)
  }
}

interface TooltipState {
  visible: boolean
  x: number
  y: number
  date: string
  weekday: string
  scoreText: string
  habitLines: string[]
  deductionText: string | null
  hint: string | null
  badge: string | null
}

const tooltip = ref<TooltipState>({
  visible: false,
  x: 0,
  y: 0,
  date: '',
  weekday: '',
  scoreText: '',
  habitLines: [],
  deductionText: null,
  hint: null,
  badge: null,
})

function deductionTextOf(cell: WallCell): string | null {
  const deductions = cell.score?.deductions ?? []
  if (deductions.length === 0) return null
  const top = deductions.reduce((a, b) => (b.points > a.points ? b : a))
  return `最大扣分：-${top.points} ${top.reason}`
}

function badgeOf(cell: WallCell): string | null {
  if (cell.isMilestone) {
    const m = markers.value.milestones.find((x) => x.date === cell.date)
    return m ? `里程碑：第 ${m.count} 天` : '里程碑'
  }
  if (cell.isBreak) return '此处曾中断连续'
  if (cell.inBest) return '历史最长连续区间'
  return null
}

function showTooltip(cell: WallCell): void {
  if (cell.isFuture || !cell.inYear) return
  const el = cellEls.get(cell.date)
  if (!el) return
  const rect = el.getBoundingClientRect()
  tooltip.value = {
    visible: true,
    x: rect.left + rect.width / 2,
    y: rect.top - 6,
    date: cell.date,
    weekday: WEEKDAY_NAMES[getWeekday(cell.date) - 1]!,
    scoreText: scoreTextOf(cell),
    habitLines: habitLinesOf(cell),
    deductionText: deductionTextOf(cell),
    hint: cell.selectable ? (cell.isToday ? '点击或回车进入编辑' : '点击或回车查看') : null,
    badge: badgeOf(cell),
  }
}

function hideTooltip(): void {
  tooltip.value.visible = false
}

watch([range, dimension], hideTooltip)

watch(
  () => checkinStore.lastSaved,
  (event) => {
    if (!event) return
    void loadData()
    if (event.date !== today) return
    const el = cellEls.get(event.date)
    if (!el) return
    el.animate(
      [
        { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
        { transform: 'scale(1.3)', boxShadow: '0 0 12px 4px var(--brand)', offset: 0.35 },
        { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
      ],
      { duration: 600, easing: 'ease-out' },
    )
  },
  { flush: 'post' },
)
</script>

<template>
  <section
    class="wall-root rounded-lg bg-surface-1 p-4"
    :class="{
      'is-zoom-12w': range === '12w',
      'is-zoom-30d': range === '30d',
    }"
  >
    <header class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div class="text-sm text-text-2">
        {{ year }} 年打卡墙
        <span v-if="markers.bestStreak" class="text-text-3">
          · 最长连续 {{ markers.bestStreak.length }} 天
        </span>
      </div>
      <div class="flex items-center gap-2">
        <n-button-group size="small">
          <n-button :type="range === 'year' ? 'primary' : 'default'" @click="range = 'year'">
            全年
          </n-button>
          <n-button :type="range === '12w' ? 'primary' : 'default'" @click="range = '12w'">
            近12周
          </n-button>
          <n-button :type="range === '30d' ? 'primary' : 'default'" @click="range = '30d'">
            近30天
          </n-button>
        </n-button-group>
        <n-select
          v-model:value="dimension"
          :options="dimensionOptions"
          size="small"
          :style="{ width: '128px' }"
        />
      </div>
    </header>

    <div v-if="trendPath" class="wall-trend" aria-hidden="true">
      <svg viewBox="0 0 100 28" preserveAspectRatio="none" class="wall-trend-svg">
        <path :d="trendPath" class="wall-trend-line" />
      </svg>
      <span class="wall-trend-label">每日得分走势</span>
    </div>

    <div class="wall-scroll" @scroll.passive="hideTooltip">
      <div class="wall-inner">
        <div class="wall-row-labels" aria-hidden="true">
          <span class="wall-row-label" style="grid-row: 1">一</span>
          <span class="wall-row-label" style="grid-row: 3">三</span>
          <span class="wall-row-label" style="grid-row: 5">五</span>
        </div>
        <div class="wall-body">
          <div class="wall-months" aria-hidden="true">
            <span
              v-for="label in monthLabels"
              :key="`${label.text}-${label.col}`"
              class="wall-month-label"
              :style="{ '--wall-col': label.col }"
            >
              {{ label.text }}
            </span>
          </div>

          <div v-if="wallStore.isLoading && !hasLoaded" class="wall-grid" aria-hidden="true">
            <div v-for="i in skeletonCount" :key="i" class="wall-cell wall-cell--skeleton" />
          </div>

          <div v-else-if="showError" class="wall-status">
            <p class="text-sm text-text-2">{{ wallStore.error }}</p>
            <n-button size="small" @click="loadData()">重试</n-button>
          </div>

          <div v-else-if="noData" class="wall-status">
            <p class="text-sm text-text-3">{{ year }} 年暂无打卡数据</p>
          </div>

          <div v-else class="wall-grid" role="grid">
            <div
              v-for="cell in cells"
              :key="cell.date"
              :class="cellClasses(cell)"
              :tabindex="cell.interactive ? 0 : -1"
              :ref="(el) => setCellRef(el, cell.date)"
              :aria-label="ariaLabelOf(cell)"
              @click="onClick(cell)"
              @mouseenter="showTooltip(cell)"
              @mouseleave="hideTooltip"
              @focus="showTooltip(cell)"
              @blur="hideTooltip"
              @keydown="onKeydown(cell, $event)"
            >
              <span v-if="cell.log?.source === 'makeup'" class="wall-dot" />
              <Star
                v-if="cell.score?.isKeyDay"
                class="wall-star"
                :size="8"
                fill="currentColor"
                stroke-width="0"
              />
              <Flag
                v-if="cell.isMilestone"
                class="wall-milestone"
                :size="8"
                fill="currentColor"
                stroke-width="0"
              />
              <TriangleAlert v-if="cell.isBreak" class="wall-break-icon" :size="8" stroke-width="2.5" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <footer class="wall-legend">
      <span class="legend-sample" :style="{ background: 'var(--wall-empty)' }" />
      <span>未记录</span>
      <span class="legend-spacer" />
      <span>少</span>
      <span class="legend-sample" :style="{ background: 'var(--wall-1)' }" />
      <span class="legend-sample" :style="{ background: 'var(--wall-2)' }" />
      <span class="legend-sample" :style="{ background: 'var(--wall-3)' }" />
      <span class="legend-sample" :style="{ background: 'var(--wall-4)' }" />
      <span>多</span>
      <span class="legend-spacer" />
      <span class="legend-sample legend-sample--best" /><span>最长连续</span>
      <span class="legend-sample legend-sample--milestone">
        <Flag :size="9" fill="currentColor" stroke-width="0" />
      </span>
      <span>里程碑</span>
      <span class="legend-sample legend-sample--break">
        <TriangleAlert :size="9" stroke-width="2.5" />
      </span>
      <span>中断</span>
      <span class="legend-spacer" />
      <span class="legend-sample legend-sample--vacation" /><span>休假</span>
      <span class="legend-sample legend-sample--makeup"><i /></span><span>补卡</span>
      <span class="legend-sample legend-sample--keyday">
        <Star :size="9" fill="currentColor" stroke-width="0" />
      </span>
      <span>关键日</span>
    </footer>

    <div
      v-if="tooltip.visible"
      class="wall-tooltip"
      role="tooltip"
      :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
    >
      <div class="tooltip-title">{{ tooltip.date }} · {{ tooltip.weekday }}</div>
      <div>{{ tooltip.scoreText }}</div>
      <div v-if="tooltip.habitLines.length" class="tooltip-habits">
        <span v-for="line in tooltip.habitLines" :key="line">{{ line }}</span>
      </div>
      <div v-if="tooltip.badge" class="tooltip-badge">{{ tooltip.badge }}</div>
      <div v-if="tooltip.deductionText" class="tooltip-deduct">{{ tooltip.deductionText }}</div>
      <div v-if="tooltip.hint" class="tooltip-hint">{{ tooltip.hint }}</div>
    </div>
  </section>
</template>

<style scoped>
.wall-root {
  --cell-size: 14px;
  --cell-gap: 3px;
  --cell-radius: 2px;
}
.wall-root.is-zoom-12w {
  --cell-size: 18px;
}
.wall-root.is-zoom-30d {
  --cell-size: 22px;
}

.wall-trend {
  position: relative;
  height: 32px;
  margin-bottom: 8px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--brand) 6%, transparent);
  overflow: hidden;
}
.wall-trend-svg {
  display: block;
  width: 100%;
  height: 100%;
}
.wall-trend-line {
  fill: none;
  stroke: color-mix(in srgb, var(--brand) 55%, transparent);
  stroke-width: 1.5;
  stroke-linejoin: round;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
}
.wall-trend-label {
  position: absolute;
  right: 8px;
  top: 4px;
  font-size: 10px;
  color: var(--text-3);
  pointer-events: none;
}

.wall-scroll {
  overflow-x: auto;
  padding-bottom: 2px;
}

.wall-inner {
  display: flex;
  gap: 8px;
  width: fit-content;
  min-width: 100%;
}

.wall-row-labels {
  display: grid;
  grid-template-rows: repeat(7, var(--cell-size));
  gap: var(--cell-gap);
  margin-top: 18px;
  font-size: 10px;
  line-height: 1;
  color: var(--text-3);
  user-select: none;
}
.wall-row-label {
  display: flex;
  align-items: center;
}

.wall-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wall-months {
  position: relative;
  height: 14px;
  font-size: 10px;
  color: var(--text-3);
  user-select: none;
}
.wall-month-label {
  position: absolute;
  top: 0;
  left: calc(var(--wall-col) * (var(--cell-size) + var(--cell-gap)));
  white-space: nowrap;
}

.wall-grid {
  display: grid;
  grid-template-rows: repeat(7, var(--cell-size));
  grid-auto-flow: column;
  grid-auto-columns: var(--cell-size);
  gap: var(--cell-gap);
}

.wall-cell {
  position: relative;
  width: var(--cell-size);
  height: var(--cell-size);
  border-radius: var(--cell-radius);
  background: var(--wall-empty);
  outline: none;
}
.wall-cell--empty {
  background: var(--wall-empty);
}
.wall-cell--l1 {
  background: var(--wall-1);
}
.wall-cell--l2 {
  background: var(--wall-2);
}
.wall-cell--l3 {
  background: var(--wall-3);
}
.wall-cell--l4 {
  background: var(--wall-4);
}
.wall-cell--placeholder {
  visibility: hidden;
}
.wall-cell--future {
  opacity: 0.18;
  pointer-events: none;
}
.wall-cell--today {
  box-shadow: 0 0 0 2px var(--brand);
}
.wall-cell--best {
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--warning) 85%, white);
}
.wall-cell--best.wall-cell--today {
  box-shadow:
    0 0 0 2px var(--brand),
    0 0 0 3.5px color-mix(in srgb, var(--warning) 85%, white);
}
.wall-cell--break {
  outline: 1px dashed var(--error);
  outline-offset: 0;
}
.wall-cell--selectable {
  cursor: pointer;
}
.wall-cell[tabindex='0']:hover {
  filter: brightness(1.25);
}
.wall-cell:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 1px;
}

.wall-cell--vacation {
  background-color: var(--wall-empty);
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 3px,
    color-mix(in srgb, var(--info) 40%, transparent) 3px 4px
  );
}

.wall-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 3px;
  height: 3px;
  border-radius: var(--radius-full);
  background: var(--brand);
  pointer-events: none;
}

.wall-star {
  position: absolute;
  right: 0;
  bottom: 0;
  color: var(--warning);
  pointer-events: none;
}

.wall-milestone {
  position: absolute;
  left: 0;
  top: 0;
  color: var(--brand-hover);
  pointer-events: none;
}

.wall-break-icon {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  color: var(--error);
  pointer-events: none;
}

.wall-cell--skeleton {
  background: var(--surface-3);
  animation: skeleton-pulse 1.4s ease-in-out infinite;
}

.wall-status {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 24px 0;
}

.wall-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin-top: 12px;
  font-size: 12px;
  color: var(--text-3);
}
.legend-sample {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  border-radius: var(--cell-radius);
  background: var(--wall-empty);
  color: var(--warning);
}
.legend-sample--best {
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--warning) 85%, white);
  background: var(--wall-3);
}
.legend-sample--milestone {
  color: var(--brand-hover);
  background: var(--wall-2);
}
.legend-sample--break {
  color: var(--error);
  outline: 1px dashed var(--error);
}
.legend-sample--vacation {
  background-color: var(--wall-empty);
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 3px,
    color-mix(in srgb, var(--info) 40%, transparent) 3px 4px
  );
}
.legend-sample--makeup {
  position: relative;
}
.legend-sample--makeup i {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 3px;
  height: 3px;
  border-radius: var(--radius-full);
  background: var(--brand);
}
.legend-spacer {
  width: 10px;
}

.wall-tooltip {
  position: fixed;
  z-index: 60;
  transform: translate(-50%, -100%);
  pointer-events: none;
  padding: 6px 10px;
  background: var(--surface-2);
  border: 1px solid var(--border-2);
  border-radius: var(--radius-sm);
  box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
  font-size: 12px;
  line-height: 1.6;
  white-space: nowrap;
  color: var(--text-1);
}
.tooltip-title {
  font-weight: 600;
}
.tooltip-habits {
  display: flex;
  flex-direction: column;
  color: var(--text-2);
}
.tooltip-badge {
  color: var(--brand-hover);
}
.tooltip-deduct {
  color: var(--text-2);
}
.tooltip-hint {
  font-size: 11px;
  color: var(--text-3);
}
</style>

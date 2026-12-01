<script setup lang="ts">
/**
 * 顶栏：品牌 + 主导航 + 数据状态指示 + 主题切换。
 * 数据状态：ok 绿点 / retrying 黄点 / file_locked 红点（可点击，弹出「请先关闭 Excel」说明）。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Moon, Sun } from 'lucide-vue-next'
import { NButton } from 'naive-ui'
import { useRoute } from 'vue-router'
import { useAppTheme } from '@/composables/useAppTheme'
import { useDataStatus } from '@/composables/useDataStatus'

const { isDark, toggleTheme } = useAppTheme()
const route = useRoute()
const { status } = useDataStatus()

const NAV = [
  { to: '/', label: '总览' },
  { to: '/plans', label: '今日规划' },
  { to: '/goals', label: '目标' },
  { to: '/insights', label: '洞察' },
  { to: '/settings', label: '设置' },
] as const

const STATUS_META = computed(() => {
  switch (status.value?.state) {
    case 'file_locked':
      return { cls: 'data-dot--error', label: '数据文件被占用' }
    case 'retrying':
      return { cls: 'data-dot--warning', label: '数据同步重试中' }
    case 'ok':
      return { cls: 'data-dot--ok', label: '数据正常' }
    default:
      return { cls: 'data-dot--unknown', label: '数据状态未知' }
  }
})

/* ---------- file_locked 说明气泡（原生实现，避免把 Naive UI 弹层机制拉进首屏包） ---------- */

const showLockedTip = ref(false)

function onDocumentClick(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return
  if (!event.target.closest('.data-status-wrap')) showLockedTip.value = false
}

function onDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') showLockedTip.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)
})

onUnmounted(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<template>
  <header
    class="flex h-14 shrink-0 items-center justify-between border-b border-border-1 bg-surface-1 px-4"
  >
    <div class="flex min-w-0 items-center gap-4 sm:gap-6">
      <div class="flex shrink-0 items-baseline gap-2">
        <span class="text-lg font-semibold text-text-1">墙记</span>
        <span class="hidden text-xs text-text-3 lg:inline">个人习惯复盘</span>
      </div>
      <nav class="app-nav flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="主导航">
        <RouterLink
          v-for="item in NAV"
          :key="item.to"
          :to="item.to"
          class="shrink-0 whitespace-nowrap rounded-md px-2 py-1.5 text-sm text-text-2 transition-colors hover:text-text-1 sm:px-3"
          :class="{ 'app-nav-active': route.path === item.to }"
          :aria-current="route.path === item.to ? 'page' : undefined"
        >
          {{ item.label }}
        </RouterLink>
      </nav>
    </div>
    <div class="flex shrink-0 items-center gap-1">
      <!-- 数据状态指示：file_locked 红点可点击弹出说明（原生气泡，Esc/点击外部关闭） -->
      <div class="data-status-wrap relative hidden sm:block">
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors hover:bg-surface-2"
          :aria-label="`${STATUS_META.label}` + (status?.state === 'file_locked' ? '，点击查看说明' : '')"
          :aria-expanded="status?.state === 'file_locked' ? showLockedTip : undefined"
          @click="status?.state === 'file_locked' && (showLockedTip = !showLockedTip)"
        >
          <span class="data-dot" :class="STATUS_META.cls" aria-hidden="true" />
          <span
            v-if="status?.state === 'file_locked'"
            class="hidden text-xs text-error sm:inline"
          >
            请先关闭 Excel
          </span>
          <span v-else class="hidden text-xs text-text-3 sm:inline">{{ STATUS_META.label }}</span>
        </button>
        <div
          v-if="status?.state === 'file_locked' && showLockedTip"
          class="data-tip absolute right-0 top-full z-50 mt-2 w-64 rounded-md border border-border-2 bg-surface-1 p-3 text-sm shadow-lg"
          role="dialog"
          aria-label="数据文件被占用说明"
        >
          <p class="font-medium text-error">数据文件被占用</p>
          <p class="mt-1 text-xs text-text-2">
            Excel 正在占用数据文件，暂时无法读写。请先关闭 Excel 文件，系统会自动恢复。
          </p>
        </div>
      </div>
      <n-button
        quaternary
        circle
        :title="isDark ? '切换到浅色主题' : '切换到深色主题'"
        :aria-label="isDark ? '切换到浅色主题' : '切换到深色主题'"
        @click="toggleTheme"
      >
        <template #icon>
          <Sun v-if="isDark" :size="18" />
          <Moon v-else :size="18" />
        </template>
      </n-button>
    </div>
  </header>
</template>

<style scoped>
.app-nav {
  scrollbar-width: none;
}

.app-nav::-webkit-scrollbar {
  display: none;
}

.app-nav-active {
  color: var(--text-1);
  background: var(--surface-2);
}

.data-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
}

.data-dot--ok {
  background: var(--success);
}

.data-dot--warning {
  background: var(--warning);
}

.data-dot--error {
  background: var(--error);
}

.data-dot--unknown {
  background: var(--text-3);
}
</style>

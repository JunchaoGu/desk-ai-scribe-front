import { computed, ref, watch, watchEffect } from 'vue'
import type { ComputedRef } from 'vue'
import type { GlobalTheme, GlobalThemeOverrides } from 'naive-ui'
import { darkTheme } from 'naive-ui'
import { naiveDarkOverrides, naiveLightOverrides } from '@/theme/naive'

/**
 * 主题模式：深色（默认）/ 浅色，持久化到 localStorage，并写入 <html data-theme="...">。
 * 刻意不依赖 @vueuse/core 的 useColorMode——它经 barrel 引入会把整个 vueuse 拉进首屏包
 * （约 340 kB 源码），这里只有 ~10 行逻辑，手写即可。
 */
const STORAGE_KEY = 'desk-ai-scribe-theme'

function initialTheme(): 'dark' | 'light' {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    /* localStorage 不可用时退回默认深色 */
  }
  return 'dark'
}

const colorMode = ref<'dark' | 'light'>(initialTheme())

// 模块加载即写入属性（app.mount 之前执行，避免主题闪烁）
watchEffect(() => {
  document.documentElement.setAttribute('data-theme', colorMode.value)
})

watch(colorMode, (value) => {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, value)
  } catch {
    /* 持久化失败不影响运行 */
  }
})

// 跨标签页同步（与 useColorMode 行为一致）
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
      colorMode.value = event.newValue
    }
  })
}

export interface AppThemeState {
  isDark: ComputedRef<boolean>
  naiveTheme: ComputedRef<GlobalTheme | null>
  themeOverrides: ComputedRef<GlobalThemeOverrides>
  toggleTheme: () => void
}

export function useAppTheme(): AppThemeState {
  const isDark = computed(() => colorMode.value === 'dark')

  const naiveTheme = computed<GlobalTheme | null>(() => (isDark.value ? darkTheme : null))

  const themeOverrides = computed<GlobalThemeOverrides>(() =>
    isDark.value ? naiveDarkOverrides : naiveLightOverrides,
  )

  const toggleTheme = (): void => {
    colorMode.value = isDark.value ? 'light' : 'dark'
  }

  return { isDark, naiveTheme, themeOverrides, toggleTheme }
}

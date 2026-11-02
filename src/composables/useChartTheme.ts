/**
 * 图表主题（任务三·封装）：让 ECharts 颜色实时跟随主题与 tokens。
 *
 * - 优先读取 html 上的 CSS 变量（getComputedStyle），保证与 DOM 完全一致；
 * - 监听 html[data-theme] 变化（useAppTheme 写入），主题切换后 theme ref 自动更新；
 * - 无 document 环境（单测/SSR）回退到 tokens.ts 静态调色板（默认深色）。
 * 组件内只消费本 composable 的颜色，不得硬编码色值。
 */
import { onMounted, onUnmounted, ref } from 'vue'
import type { Ref } from 'vue'
import { darkPalette, lightPalette } from '@/styles/tokens'
import type { Palette } from '@/styles/tokens'

export interface ChartTheme {
  text1: string
  text2: string
  text3: string
  border1: string
  border2: string
  surface1: string
  surface2: string
  brand: string
  success: string
  warning: string
  error: string
  info: string
  wallEmpty: string
  /** 热力图 5 档色（低 → 高） */
  wallLevels: string[]
  /** 多系列调色板（习惯维度等） */
  series: string[]
  fontSans: string
}

const CSS_KEYS: readonly (readonly [keyof Pick<ChartTheme, 'text1' | 'text2' | 'text3' | 'border1' | 'border2' | 'surface1' | 'surface2' | 'brand' | 'success' | 'warning' | 'error' | 'info' | 'wallEmpty'>, string])[] = [
  ['text1', '--text-1'],
  ['text2', '--text-2'],
  ['text3', '--text-3'],
  ['border1', '--border-1'],
  ['border2', '--border-2'],
  ['surface1', '--surface-1'],
  ['surface2', '--surface-2'],
  ['brand', '--brand'],
  ['success', '--success'],
  ['warning', '--warning'],
  ['error', '--error'],
  ['info', '--info'],
  ['wallEmpty', '--wall-empty'],
]

const WALL_KEYS = ['--wall-0', '--wall-1', '--wall-2', '--wall-3', '--wall-4'] as const

function build(palette: Palette, css?: CSSStyleDeclaration): ChartTheme {
  const read = (key: string, fallback: string): string =>
    (css?.getPropertyValue(key).trim() || fallback)
  const theme = {} as ChartTheme
  for (const [field, cssKey] of CSS_KEYS) {
    theme[field] = read(cssKey, palette[field])
  }
  theme.wallLevels = WALL_KEYS.map((key, i) => read(key, palette.wallLevels[i]))
  theme.series = [
    theme.brand,
    theme.success,
    theme.warning,
    theme.info,
    theme.error,
  ]
  theme.fontSans = palette.fontSans
  return theme
}

function readTheme(): ChartTheme {
  if (typeof document === 'undefined') return build(darkPalette)
  const isLight = document.documentElement.getAttribute('data-theme') === 'light'
  return build(isLight ? lightPalette : darkPalette, getComputedStyle(document.documentElement))
}

/** 使用图表主题：返回的 theme 在主题切换（html[data-theme] 变化）后自动更新 */
export function useChartTheme(): { theme: Readonly<Ref<ChartTheme>> } {
  const theme = ref<ChartTheme>(readTheme())

  let observer: MutationObserver | null = null

  onMounted(() => {
    observer = new MutationObserver(() => {
      theme.value = readTheme()
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
  })

  onUnmounted(() => {
    observer?.disconnect()
    observer = null
  })

  return { theme }
}

/** 统一的克制动画与字体基线，供各图表 option 展开 */
export function chartBaseOption(t: ChartTheme) {
  return {
    textStyle: { fontFamily: t.fontSans, color: t.text1 },
    animationDuration: 300,
    animationDurationUpdate: 300,
    animationEasing: 'cubicOut' as const,
  }
}

/** 将 #RRGGBB 令牌色转为 rgba() 字符串（供 ECharts areaStyle 等半透明场景） */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(0, 0, 0, ${alpha})`
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

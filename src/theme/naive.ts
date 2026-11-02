/**
 * Naive UI 主题：themeOverrides 与设计令牌对齐，深色/浅色集中在本文件维护。
 * 组件内使用 n-* 组件时不需要再写任何颜色。
 */
import type { GlobalThemeOverrides } from 'naive-ui'
import { darkPalette, lightPalette } from '@/styles/tokens'
import type { Palette } from '@/styles/tokens'

function buildOverrides(p: Palette): GlobalThemeOverrides {
  return {
    common: {
      primaryColor: p.brand,
      primaryColorHover: p.brandHover,
      primaryColorPressed: p.brandPressed,
      primaryColorSuppl: p.brand,
      infoColor: p.info,
      successColor: p.success,
      warningColor: p.warning,
      errorColor: p.error,
      bodyColor: p.bgBase,
      cardColor: p.surface1,
      modalColor: p.surface2,
      popoverColor: p.surface2,
      tableColor: p.surface1,
      textColorBase: p.text1,
      textColor1: p.text1,
      textColor2: p.text2,
      textColor3: p.text3,
      borderColor: p.border1,
      dividerColor: p.border2,
      borderRadius: p.radiusMd,
      borderRadiusSmall: p.radiusSm,
      fontFamily: p.fontSans,
    },
  }
}

/** 深色主题（默认） */
export const naiveDarkOverrides: GlobalThemeOverrides = buildOverrides(darkPalette)

/** 浅色主题 */
export const naiveLightOverrides: GlobalThemeOverrides = buildOverrides(lightPalette)

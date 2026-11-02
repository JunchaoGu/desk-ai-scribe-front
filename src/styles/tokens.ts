/**
 * 设计令牌（JS 侧）
 *
 * 与 src/styles/tokens.css 保持同步：本文件供 Naive UI themeOverrides、
 * ECharts 等 JS 场景使用。修改任何一边时务必同步另一边。
 */

export interface Palette {
  brand: string
  brandHover: string
  brandPressed: string
  bgBase: string
  surface1: string
  surface2: string
  surface3: string
  text1: string
  text2: string
  text3: string
  border1: string
  border2: string
  success: string
  warning: string
  error: string
  info: string
  radiusSm: string
  radiusMd: string
  radiusLg: string
  fontSans: string
  /** 打卡墙：未记录格颜色 */
  wallEmpty: string
  /** 打卡墙：得分 0-100 的 5 档颜色，从低到高 */
  wallLevels: [string, string, string, string, string]
}

export const darkPalette: Palette = {
  brand: '#5b8cff',
  brandHover: '#7ba3ff',
  brandPressed: '#4476e8',
  bgBase: '#0f1216',
  surface1: '#161a21',
  surface2: '#1d222c',
  surface3: '#262c38',
  text1: '#e6e9f0',
  text2: '#a6adbd',
  text3: '#68707f',
  border1: '#2a3140',
  border2: '#3a4354',
  success: '#3fce7a',
  warning: '#f5b84d',
  error: '#f0606a',
  info: '#58a6ff',
  radiusSm: '6px',
  radiusMd: '10px',
  radiusLg: '14px',
  fontSans:
    "-apple-system, 'Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Helvetica Neue', Arial, sans-serif",
  wallEmpty: '#171c25',
  wallLevels: ['#232a36', '#0e4d33', '#1f7a3d', '#2ea043', '#39d353'],
}

export const lightPalette: Palette = {
  brand: '#3b6fe0',
  brandHover: '#5a86e8',
  brandPressed: '#2f5cc4',
  bgBase: '#f5f6f8',
  surface1: '#ffffff',
  surface2: '#eceef2',
  surface3: '#e3e6ec',
  text1: '#1c2128',
  text2: '#4d5665',
  text3: '#8b93a1',
  border1: '#dde1e8',
  border2: '#cdd3dc',
  success: '#1f9d55',
  warning: '#c98a12',
  error: '#d64045',
  info: '#2f7fd1',
  radiusSm: '6px',
  radiusMd: '10px',
  radiusLg: '14px',
  fontSans:
    "-apple-system, 'Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Helvetica Neue', Arial, sans-serif",
  wallEmpty: '#e8eaee',
  wallLevels: ['#f0f2f5', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
}

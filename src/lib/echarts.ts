/**
 * ECharts 按需引入注册表。
 * 新增图表类型/组件时，在此追加注册（main.ts 已做副作用引入）。
 * 对应 PRD 的图表需求：折线、柱状、热力图、雷达、饼图。
 */
import { use } from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, PieChart, RadarChart } from 'echarts/charts'
import {
  CalendarComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  MarkPointComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([
  CanvasRenderer,
  LineChart,
  BarChart,
  HeatmapChart,
  RadarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  VisualMapComponent,
  MarkLineComponent,
  MarkPointComponent,
  DataZoomComponent,
  // 洞察页：日历热力图坐标系 + 雷达坐标系
  CalendarComponent,
  RadarComponent,
])

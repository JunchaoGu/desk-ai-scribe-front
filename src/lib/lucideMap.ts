/**
 * 图标名 → lucide 组件共享映射（打卡问卷、日记忆卡、目标卡共用同一套图标名）。
 * 未知图标名回退默认图标（CircleHelp）。
 */
import {
  BookOpen,
  CircleHelp,
  Dumbbell,
  Flower2,
  GlassWater,
  Moon,
  Smile,
  Timer,
  Wine,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export const LUCIDE_ICONS: Record<string, Component> = {
  moon: Moon,
  dumbbell: Dumbbell,
  wine: Wine,
  'glass-water': GlassWater,
  'book-open': BookOpen,
  smile: Smile,
  'flower-2': Flower2,
  timer: Timer,
}

/** 图标名解析；无图标名返回 null（调用方自行决定是否显示），未知名称回退默认图标 */
export function resolveIcon(name?: string): Component | null {
  if (!name) return null
  return LUCIDE_ICONS[name] ?? CircleHelp
}

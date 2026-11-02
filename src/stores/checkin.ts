/**
 * 打卡 store：只封装对 api 的调用与加载/保存状态，不含业务计算。
 * 状态：表单（含历史快照）、当日日志、模式（today/makeup/readonly）。
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { CheckinForm, CheckinSubmission, DailyLog, SaveResult } from '@/api'
import { toErrorMessage } from '@/lib/error'

/** 保存成功事件：每次保存成功都会生成一个新对象（tick 递增），供打卡墙等监听播放动画 */
export interface CheckinSaveEvent {
  date: string
  tick: number
}

/** 表单版本变化事件（应用/撤销教练提案后发出），供打卡面板重载并迁移草稿 */
export interface CheckinFormChangeEvent {
  tick: number
  version: number
}

export const useCheckinStore = defineStore('checkin', () => {
  const form = ref<CheckinForm | null>(null)
  const log = ref<DailyLog | null>(null)
  const mode = ref<'today' | 'makeup' | 'readonly' | null>(null)
  const isLoading = ref(false)
  const isSaving = ref(false)
  const error = ref<string | null>(null)
  const lastSaved = ref<CheckinSaveEvent | null>(null)
  const formChanged = ref<CheckinFormChangeEvent | null>(null)
  let saveTick = 0
  let formTick = 0

  /** 应用/撤销教练提案成功后调用：通知首页打卡面板重新加载表单（草稿按题目 id 迁移） */
  function notifyFormChanged(version: number): void {
    formTick += 1
    formChanged.value = { tick: formTick, version }
  }

  async function load(date: string): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const result = await api.getCheckinForm(date)
      form.value = result.form
      log.value = result.log
      mode.value = result.mode
    } catch (e) {
      error.value = toErrorMessage(e)
    } finally {
      isLoading.value = false
    }
  }

  /** 保存打卡；成功后以 api.getDay 的返回为准同步本地状态 */
  async function save(date: string, submission: CheckinSubmission): Promise<SaveResult | null> {
    isSaving.value = true
    error.value = null
    try {
      const result = await api.saveCheckin(date, submission)
      const day = await api.getDay(date)
      if (day.log) log.value = day.log
      // 每次保存成功都发一次事件（新对象 + tick 递增，同一天第 2、3 次保存同样触发）
      saveTick += 1
      lastSaved.value = { date, tick: saveTick }
      return result
    } catch (e) {
      error.value = toErrorMessage(e)
      return null
    } finally {
      isSaving.value = false
    }
  }

  return {
    form,
    log,
    mode,
    isLoading,
    isSaving,
    error,
    lastSaved,
    formChanged,
    notifyFormChanged,
    load,
    save,
  }
})

<script setup lang="ts">
/**
 * 设置页（只读版「题目版本记录」）：
 * api.getFormHistory 列表展示 版本号 / 时间 / 修改者 / 摘要；当前版本有标记。
 * 本期不做回滚按钮（回滚仅通过教练页提案卡的「撤销」）。
 */
import { computed, onMounted, ref } from 'vue'
import dayjs from 'dayjs'
import { api } from '@/api'
import type { FormVersionInfo } from '@/api'
import { toErrorMessage } from '@/lib/error'
import { todayStr } from '@/lib/date'
import ErrorBlock from '@/components/common/ErrorBlock.vue'
import EmptyBlock from '@/components/common/EmptyBlock.vue'

const BY_LABEL: Record<FormVersionInfo['updatedBy'], string> = {
  user: '用户',
  coach: '教练',
  system: '系统',
}

const history = ref<FormVersionInfo[] | null>(null)
const isLoading = ref(false)
const error = ref<string | null>(null)
/** 当前题目表版本（与 getFormHistory 对照出「当前版本」标记） */
const currentVersion = ref<number | null>(null)

async function load(): Promise<void> {
  isLoading.value = true
  error.value = null
  try {
    const [list, form] = await Promise.all([api.getFormHistory(), api.getCheckinForm(todayStr())])
    // 接口返回按版本降序；排序仅用于展示顺序
    history.value = [...list].sort((a, b) => b.version - a.version)
    currentVersion.value = form.form?.version ?? null
  } catch (e) {
    error.value = toErrorMessage(e)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => void load())

const list = computed(() => history.value ?? [])
</script>

<template>
  <main class="mx-auto w-full max-w-3xl px-6 py-6">
    <h1 class="text-xl font-semibold text-text-1">设置</h1>

    <section class="mt-4 rounded-lg border border-border-1 bg-surface-1" aria-label="题目版本记录">
      <header class="border-b border-border-1 px-4 py-3">
        <h2 class="text-sm font-semibold text-text-1">题目版本记录</h2>
        <p class="mt-0.5 text-xs text-text-3">只读展示。回滚仅通过教练页提案卡的「撤销此次修改」进行。</p>
      </header>

      <!-- 三态：骨架 / 错误 / 空 / 列表 -->
      <div v-if="isLoading && !history" class="flex flex-col gap-3 p-4" aria-busy="true">
        <div class="skeleton-pulse h-5 w-40" aria-hidden="true" />
        <div class="skeleton-pulse h-16 w-full" aria-hidden="true" />
        <div class="skeleton-pulse h-16 w-full" aria-hidden="true" />
      </div>

      <div v-else-if="error && !history" class="p-4">
        <ErrorBlock :error="error" @retry="load" />
      </div>

      <div v-else-if="history && history.length === 0" class="p-4">
        <EmptyBlock text="暂无版本记录" />
      </div>

      <ul v-else class="divide-y divide-border-1">
        <li
          v-for="item in list"
          :key="item.version"
          class="flex items-start gap-3 px-4 py-3"
        >
          <span
            class="settings-version mt-0.5 flex h-6 min-w-8 items-center justify-center rounded-md px-1.5 text-xs font-semibold tabular-nums"
            :class="item.version === currentVersion ? 'settings-version--current' : 'settings-version--old'"
          >
            v{{ item.version }}
          </span>
          <div class="min-w-0 flex-1">
            <p class="text-sm text-text-1">{{ item.summary }}</p>
            <p class="mt-0.5 text-xs text-text-3 tabular-nums">
              {{ dayjs(item.updatedAt).format('YYYY-MM-DD HH:mm') }} · {{ BY_LABEL[item.updatedBy] }}
            </p>
          </div>
          <span
            v-if="item.version === currentVersion"
            class="settings-current mt-0.5 shrink-0 text-xs font-medium"
          >
            当前版本
          </span>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.settings-version--current {
  color: var(--brand);
  border: 1px solid color-mix(in srgb, var(--brand) 45%, transparent);
  background: color-mix(in srgb, var(--brand) 10%, transparent);
}

.settings-version--old {
  color: var(--text-2);
  border: 1px solid var(--border-1);
  background: var(--surface-2);
}

.settings-current {
  color: var(--success);
}
</style>

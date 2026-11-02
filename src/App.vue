<script setup lang="ts">
/**
 * 应用外壳：Naive UI 主题/语言提供者 + 顶栏 + 路由视图。
 * 启动时清理 14 天前的本地草稿（失败不影响应用）。
 */
import { onMounted } from 'vue'
import { NConfigProvider, NDialogProvider, NMessageProvider, dateZhCN, zhCN } from 'naive-ui'
import AppHeader from '@/components/AppHeader.vue'
import { useAppTheme } from '@/composables/useAppTheme'
import { cleanupOldDrafts } from '@/lib/draftCleanup'

const { naiveTheme, themeOverrides } = useAppTheme()

onMounted(() => {
  try {
    cleanupOldDrafts()
  } catch {
    // localStorage 不可用（隐私模式等）时静默跳过
  }
})
</script>

<template>
  <n-config-provider
    :theme="naiveTheme"
    :theme-overrides="themeOverrides"
    :locale="zhCN"
    :date-locale="dateZhCN"
  >
    <n-message-provider>
      <n-dialog-provider>
        <div class="flex min-h-screen flex-col bg-bg text-text-1">
          <AppHeader />
          <div class="flex-1">
            <router-view />
          </div>
        </div>
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

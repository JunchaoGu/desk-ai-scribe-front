import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import { api } from '@/api'
import App from './App.vue'
import { router } from './router'
import '@/styles/main.css'

// PWA：注册 Service Worker（仅生产构建启用；autoUpdate 静默升级到新版本）
registerSW({ immediate: true })

if (import.meta.env.DEV) {
  // 开发期验收入口：控制台调用，如
  //   await window.api.getWall(2026)
  //   await window.api.getReportStats('4w')
  window.api = api
}

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

app.mount('#app')

if (import.meta.env.DEV) {
  // 验收"保存成功 → 点亮动画"：在打卡抽屉落地前，可这样在控制台触发
  //   const store = useCheckinStore(window.pinia)
  //   await store.save('2026-11-01', { formVersion: 2, source: 'checkin', reflection: '', answers: {...} })
  window.pinia = pinia
}

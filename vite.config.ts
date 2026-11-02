import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    // PWA：Edge/Chrome 可「安装为应用」，Windows 上以独立窗口运行
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '墙记 · 个人习惯复盘',
        short_name: '墙记',
        description: '单用户个人习惯打卡与复盘',
        lang: 'zh-CN',
        start_url: '/',
        display: 'standalone',
        background_color: '#0f1216',
        theme_color: '#0f1216',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // 前端为纯静态 SPA（数据走 api），预缓存首屏资源即可
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
      devOptions: {
        // 开发环境不注册 SW（避免干扰热更新与调试）；仅构建产物启用
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // 允许局域网访问（PRD 阶段 2：手机访问电脑 IP）
    host: true,
  },
})

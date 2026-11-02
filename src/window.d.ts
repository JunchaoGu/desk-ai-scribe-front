import type { Pinia } from 'pinia'
import type { LifelogApi } from './api'

declare global {
  interface Window {
    /** 仅 DEV 模式注入（见 main.ts），供控制台调试验收 API */
    api?: LifelogApi
    /** 仅 DEV 模式注入（见 main.ts），供控制台驱动 store 验收交互 */
    pinia?: Pinia
  }
}

export {}

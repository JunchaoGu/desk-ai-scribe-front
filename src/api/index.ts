/**
 * API 统一出口（契约【三】）。
 *
 * 组件【禁止】直接 import mock 内部实现或 fetch，只能通过本文件导出的 `api` 实例访问数据。
 * 由环境变量 VITE_API_MODE 切换实现：mock（默认）| http。
 */
import { HttpLifelogApi } from './http'
import { MockLifelogApi } from './mock'
import type { LifelogApi } from './types'

export * from './types'
export { ApiError } from './errors'

export function createApi(): LifelogApi {
  const mode = import.meta.env.VITE_API_MODE
  return mode === 'http' ? new HttpLifelogApi() : new MockLifelogApi()
}

/** 全局唯一数据访问实例（开发控制台可用 window.api 调试） */
export const api: LifelogApi = createApi()

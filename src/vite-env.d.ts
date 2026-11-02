/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** API 模式：mock（默认）| http，见 src/api/index.ts */
  readonly VITE_API_MODE?: 'mock' | 'http'
  /** http 模式下后端基础地址，如 http://127.0.0.1:8000 */
  readonly VITE_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

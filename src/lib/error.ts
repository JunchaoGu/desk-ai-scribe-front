/** 将任意异常转为可展示的字符串 */
export function toErrorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  return String(e)
}

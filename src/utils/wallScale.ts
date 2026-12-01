/**
 * 打卡墙颜色分档（GitHub 风格热力）。
 * 阈值可配置；默认：<60 → L1，60–74 → L2，75–89 → L3，≥90 → L4。
 * null（未记录）→ level 0（未记录档），与 0 分（L1）严格区分。
 *
 * 颜色不在此处定义：组件用 level 映射 tokens.css 的 --wall-* CSS 变量。
 */
export type WallLevel = 0 | 1 | 2 | 3 | 4

export const DEFAULT_WALL_THRESHOLDS: readonly [number, number, number] = [60, 75, 90]

/** 得分 → 分档：null → 0（未记录），否则按阈值落到 1-4 档 */
export function getWallLevel(
  score: number | null,
  thresholds: readonly number[] = DEFAULT_WALL_THRESHOLDS,
): WallLevel {
  if (score === null) return 0
  if (score < thresholds[0]!) return 1
  if (score < thresholds[1]!) return 2
  if (score < thresholds[2]!) return 3
  return 4
}

/**
 * 评分尚未接入时的展示兜底：按当天「记录项数」分档。
 * 这不是官方分数，只用于让打卡墙在只有原始记录时仍有深浅层次。
 */
export function getRecordLevel(answeredCount: number): WallLevel {
  if (answeredCount <= 0) return 0
  if (answeredCount === 1) return 1
  if (answeredCount === 2) return 2
  if (answeredCount === 3) return 3
  return 4
}

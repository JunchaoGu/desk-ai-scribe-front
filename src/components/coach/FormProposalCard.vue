<script setup lang="ts">
/**
 * 改题提案卡（渲染在带 proposal 的助手消息下方）。
 *
 * - diffLines 直接渲染 api 返回内容，前端绝不自算 diff；
 * - 新增题无 habitId 时注明「新题默认仅记录，不计分」（纯展示判断）；
 * - 按钮随 status 变化：pending 可应用/暂不需要；applied 可撤销/去看看；
 *   rejected/reverted/expired 灰态。
 * - 教练永远只是「提议」：所有动作走 api（apply/reject/revert），
 *   未点「应用修改」表单绝不变化。
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, useMessage } from 'naive-ui'
import { ArrowUpDown, Minus, PencilLine, Plus } from 'lucide-vue-next'
import type { FormChangeProposal } from '@/api'
import { useCoachStore } from '@/stores/coach'
import {
  DIFF_TYPE_META,
  effectiveFromText,
  hasUnscoredNewQuestion,
} from './proposalCardLogic'

const props = defineProps<{ proposal: FormChangeProposal }>()

const router = useRouter()
const message = useMessage()
const coachStore = useCoachStore()

type BusyKind = 'apply' | 'reject' | 'revert' | null
const busy = ref<BusyKind>(null)

const DIFF_ICONS = {
  add: Plus,
  modify: PencilLine,
  archive: Minus,
  reorder: ArrowUpDown,
} as const

const unscoredNewQuestion = hasUnscoredNewQuestion(props.proposal.ops)

/* ---------- 动作 ---------- */

async function handleApply(): Promise<void> {
  busy.value = 'apply'
  const result = await coachStore.applyProposal(props.proposal.id)
  busy.value = null
  if (result.ok) {
    message.success(`打卡题目已更新到 v${result.version}`)
  } else {
    message.error(coachStore.error ?? '应用失败，请重试')
  }
}

async function handleReject(): Promise<void> {
  busy.value = 'reject'
  const ok = await coachStore.rejectProposal(props.proposal.id)
  busy.value = null
  if (ok) message.success('已忽略该提案')
  else message.error(coachStore.error ?? '操作失败，请重试')
}

async function handleRevert(): Promise<void> {
  busy.value = 'revert'
  const result = await coachStore.revertProposal(props.proposal.id)
  busy.value = null
  if (result.ok) {
    message.success(`已撤销，题目表已更新到 v${result.version}`)
  } else {
    message.error(coachStore.error ?? '撤销失败，请重试')
  }
}

function goHome(): void {
  void router.push('/')
}
</script>

<template>
  <section class="proposal-card" aria-label="教练改题提案">
    <header class="proposal-head">
      <h3 class="proposal-title">教练建议调整打卡题目</h3>
      <span class="proposal-when">{{ effectiveFromText(proposal.effectiveFrom) }}</span>
    </header>

    <p class="proposal-summary">{{ proposal.summary }}</p>
    <p v-if="proposal.reason" class="proposal-reason">理由：{{ proposal.reason }}</p>

    <!-- 变更清单：直接渲染 api 返回的 diffLines（前端不自算 diff） -->
    <ul class="proposal-diff">
      <li
        v-for="(line, i) in proposal.diffLines"
        :key="i"
        class="proposal-line"
        :style="{ color: DIFF_TYPE_META[line.type].color }"
      >
        <component :is="DIFF_ICONS[line.type]" :size="13" class="proposal-line-icon" aria-hidden="true" />
        <span class="proposal-line-text">{{ line.text }}</span>
      </li>
    </ul>

    <p v-if="unscoredNewQuestion" class="proposal-note">
      新题默认仅记录，不计分；如需计分请在评分规则中单独设置
    </p>

    <!-- 状态与操作 -->
    <div class="proposal-actions">
      <template v-if="proposal.status === 'pending'">
        <NButton type="primary" size="small" :loading="busy === 'apply'" @click="handleApply">
          应用修改
        </NButton>
        <NButton quaternary size="small" :loading="busy === 'reject'" @click="handleReject">
          暂不需要
        </NButton>
      </template>

      <template v-else-if="proposal.status === 'applied'">
        <span class="proposal-status proposal-status--applied">
          已应用 · {{ proposal.resultingVersion ? `题目表 v${proposal.resultingVersion}` : '题目表已更新' }}
        </span>
        <NButton quaternary size="small" :loading="busy === 'revert'" @click="handleRevert">
          撤销此次修改
        </NButton>
        <NButton type="primary" size="small" @click="goHome">去看看</NButton>
      </template>

      <span v-else-if="proposal.status === 'rejected'" class="proposal-status proposal-status--gray">
        已忽略
      </span>
      <span v-else-if="proposal.status === 'reverted'" class="proposal-status proposal-status--gray">
        已撤销
      </span>
      <span v-else-if="proposal.status === 'expired'" class="proposal-status proposal-status--gray">
        已过期，请让教练重新提议
      </span>
    </div>
  </section>
</template>

<style scoped>
.proposal-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 4px 0;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--brand) 35%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--brand) 6%, var(--surface-1));
  max-width: min(76%, 560px);
}

.proposal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.proposal-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
}

.proposal-when {
  flex: none;
  font-size: 11px;
  color: var(--brand);
}

.proposal-summary {
  font-size: 13px;
  color: var(--text-1);
}

.proposal-reason {
  font-size: 12px;
  color: var(--text-2);
}

.proposal-diff {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.proposal-line {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  font-family: var(--font-mono, monospace);
}

.proposal-line-icon {
  flex: none;
  align-self: center;
}

.proposal-line-text {
  word-break: break-all;
}

.proposal-note {
  font-size: 11px;
  color: var(--text-3);
}

.proposal-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.proposal-status {
  font-size: 12px;
}

.proposal-status--applied {
  color: var(--success);
}

.proposal-status--gray {
  color: var(--text-3);
}
</style>

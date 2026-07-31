import { normalizeGift } from './gift.js'

export function giftRelationshipGain({ repeatCount = 0, preferenceMatch = 0 } = {}) {
  const repeat = Math.max(0, Number(repeatCount) || 0)
  const match = Math.max(0, Math.min(1, Number(preferenceMatch) || 0))
  return Number(((2 + match * 2) / Math.pow(1 + repeat, 1.35)).toFixed(3))
}

export function chooseReturnGift({ love = 0, independence = 50, lastReturnGiftAt, now = new Date() } = {}) {
  if (Number(love) < 55 || Number(independence) < 35) return null
  const current = new Date(now).getTime()
  const previous = new Date(lastReturnGiftAt || 0).getTime()
  if (Number.isFinite(previous) && previous > 0 && current - previous < 14 * 86_400_000) return null
  return normalizeGift({ name: '手写记录卡', source: 'kaltsit', meaning: '把我们最近共同完成的事留作纪念', message: '不是交换条件。只是我想把它交给你。', firstReceivedAt: new Date(current), preferenceMatch: 0.7, displaySlot: 'keepsake-1' })
}

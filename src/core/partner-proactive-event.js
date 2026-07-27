import { createHash } from 'node:crypto'

const CATEGORIES = Object.freeze(['daily', 'intimacy', 'care', 'shared-life', 'reunion'])
const RESPONSES = Object.freeze(['pending', 'responded', 'declined', 'expired'])
const SENSITIVE = /(token|secret|password|credential|screen|window|audio|raw|private)/i
const text = (value, limit) => String(value || '').trim().slice(0, limit)

function metadata(value) {
  const result = {}
  if (!value || typeof value !== 'object') return result
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE.test(key)) continue
    if (typeof item === 'string') result[key.slice(0, 60)] = item.slice(0, 240)
    else if (typeof item === 'number' && Number.isFinite(item)) result[key.slice(0, 60)] = item
    else if (typeof item === 'boolean') result[key.slice(0, 60)] = item
  }
  return result
}

export function normalizePartnerProactiveEvent(input = {}) {
  const category = CATEGORIES.includes(input.category) ? input.category : 'daily'
  const value = {
    category,
    reason: text(input.reason, 80) || 'continuity',
    strategy: text(input.strategy, 80) || 'gentle',
    action: text(input.action, 80) || 'check-in',
    opening: text(input.opening, 120),
    topic: text(input.topic, 160),
    responseStatus: RESPONSES.includes(input.responseStatus) ? input.responseStatus : 'pending',
    followUpAt: input.followUpAt && Number.isFinite(new Date(input.followUpAt).getTime()) ? new Date(input.followUpAt).toISOString() : null,
    recentCount: Math.max(0, Math.min(100, Math.trunc(Number(input.recentCount) || 0))),
    createdAt: input.createdAt && Number.isFinite(new Date(input.createdAt).getTime()) ? new Date(input.createdAt).toISOString() : new Date().toISOString(),
    metadata: metadata(input.metadata)
  }
  value.id = text(input.id, 120) || `pro-${partnerProactiveKey(value).slice(0, 24)}`
  return value
}

export function partnerProactiveKey(input = {}) {
  const fact = [input.category || 'daily', input.reason || 'continuity', input.action || 'check-in', input.topic || ''].map(value => text(value, 160))
  return createHash('sha256').update(JSON.stringify(fact)).digest('hex')
}

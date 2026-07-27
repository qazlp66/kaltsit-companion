import { createHash, randomUUID } from 'node:crypto'

export const COMPANION_EVENT_TYPES = Object.freeze([
  'care.received', 'chat.completed', 'voice.completed', 'touch.accepted',
  'task.completed', 'task.failed', 'gift.received', 'gift.returned',
  'date.invited', 'date.completed', 'promise.kept', 'promise.broken',
  'conflict.explicit', 'conflict.repaired', 'rest.completed', 'intimacy.accepted',
  'relationship.stage', 'shared.first', 'shared.nickname', 'shared.anniversary',
  'reunion.completed', 'proactive.responded', 'offline', 'no-response',
  'app.closed', 'interaction.refused', 'intimacy.refused', 'adult-mode.off',
  'migration.imported'
])

const SOURCES = Object.freeze(['user', 'system', 'tool', 'rule', 'llm-candidate', 'migration'])
const SCOPES = Object.freeze(['global', 'task', 'daily', 'intimate', 'rp-private'])
const SENSITIVE_KEY = /(secret|token|password|credential|screen|image|audio|waveform|private.?text|raw)/i

function cleanValue(value, depth = 0) {
  if (depth > 3) return undefined
  if (typeof value === 'string') return value.slice(0, 1000)
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean' || value === null) return value
  if (Array.isArray(value)) return value.slice(0, 20).map(item => cleanValue(item, depth + 1)).filter(item => item !== undefined)
  if (!value || typeof value !== 'object') return undefined
  const result = {}
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) continue
    const cleaned = cleanValue(item, depth + 1)
    if (cleaned !== undefined) result[String(key).slice(0, 80)] = cleaned
  }
  return result
}

function isoTimestamp(value) {
  const time = new Date(value ?? Date.now())
  if (!Number.isFinite(time.getTime())) throw new TypeError('Invalid companion event timestamp')
  return time.toISOString()
}

function deterministicId(event) {
  const fact = JSON.stringify([event.type, event.timestamp, event.source, event.scope, event.metadata])
  return `evt-${createHash('sha256').update(fact).digest('hex').slice(0, 24)}`
}

export function normalizeCompanionEvent(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Companion event must be an object')
  const type = String(input.type || '').trim()
  if (!COMPANION_EVENT_TYPES.includes(type)) throw new TypeError(`Unknown companion event type: ${type || '(empty)'}`)
  const source = SOURCES.includes(input.source) ? input.source : 'system'
  const scope = SCOPES.includes(input.scope) ? input.scope : 'global'
  const timestamp = isoTimestamp(input.timestamp)
  const metadata = cleanValue(input.metadata) || {}
  const provisional = { type, timestamp, source, scope, metadata }
  const requestedId = String(input.id || '').trim()
  const id = requestedId ? requestedId.slice(0, 120) : deterministicId(provisional)
  return Object.freeze({
    id: id || randomUUID(),
    ...provisional
  })
}

export function companionEventKey(event) {
  return normalizeCompanionEvent(event).id
}

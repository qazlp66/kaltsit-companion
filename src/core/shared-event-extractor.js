import { normalizeCompanionEvent } from './companion-event.js'

const TYPES = Object.freeze({
  'shared.first': 'first', 'relationship.stage': 'relationship-stage', 'gift.received': 'gift',
  'date.completed': 'date', 'shared.nickname': 'nickname', 'promise.kept': 'promise',
  'task.completed': 'major-task', 'shared.anniversary': 'anniversary'
})

export function extractSharedEvent(inputEvent, { existingSourceEventIds = [] } = {}) {
  let event
  try { event = normalizeCompanionEvent(inputEvent) } catch { return null }
  if (!TYPES[event.type] || existingSourceEventIds.includes(event.id)) return null
  if (event.type === 'task.completed' && event.metadata.significance !== 'major') return null
  if (event.source === 'llm-candidate' && !['shared.first', 'gift.received', 'date.completed', 'shared.nickname', 'promise.kept', 'shared.anniversary'].includes(event.type)) return null
  const title = String(event.metadata.title || event.metadata.name || TYPES[event.type]).slice(0, 160)
  return {
    type: TYPES[event.type], title, summary: String(event.metadata.summary || title).slice(0, 500),
    scope: event.scope, sourceEventId: event.id, occurredAt: event.timestamp,
    significance: ['relationship-stage', 'date', 'anniversary'].includes(TYPES[event.type]) ? 'high' : 'medium'
  }
}

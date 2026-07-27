import { normalizeCompanionEvent } from './companion-event.js'
import { normalizeRelationshipState } from './relationship-state.js'

const DIMENSIONS = Object.freeze(['affection', 'love', 'dependency', 'desire', 'possessiveness', 'security', 'boundary'])
const PROTECTED_EVENTS = new Set(['offline', 'no-response', 'app.closed', 'interaction.refused', 'intimacy.refused', 'adult-mode.off'])
const KEY_EVENTS = new Set(['date.completed', 'promise.kept', 'shared.first', 'shared.nickname', 'shared.anniversary'])

const POSITIVE_DELTAS = Object.freeze({
  'care.received': { affection: 2, love: 1, security: 2 },
  'chat.completed': { affection: 0.5, security: 0.25 },
  'voice.completed': { affection: 0.75, dependency: 0.25 },
  'touch.accepted': { affection: 1, desire: 0.75, security: 0.25 },
  'task.completed': { affection: 1.5, love: 0.5, security: 1 },
  'gift.received': { affection: 3, love: 1.5, security: 0.5 },
  'gift.returned': { affection: 1, love: 1 },
  'date.completed': { affection: 4, love: 3, dependency: 1, desire: 1, security: 2 },
  'promise.kept': { affection: 2, love: 2, security: 3 },
  'conflict.repaired': { affection: 2, love: 1, security: 4, boundary: 2 },
  'intimacy.accepted': { love: 1, desire: 2, security: 1 },
  'reunion.completed': { affection: 1, love: 0.5, security: 1 },
  'proactive.responded': { affection: 0.5, dependency: 0.25 },
  'shared.first': { affection: 2, love: 2, keyEventCount: 1 },
  'shared.nickname': { affection: 1, love: 1, keyEventCount: 1 },
  'shared.anniversary': { affection: 2, love: 2, security: 1, keyEventCount: 1 }
})

const NEGATIVE_DELTAS = Object.freeze({
  'conflict.explicit': { affection: -3, love: -1, dependency: -1, security: -4, boundary: 1 },
  'promise.broken': { affection: -4, love: -2, security: -5 },
  'task.failed': { security: -1 }
})

function scaleDeltas(deltas, scale) {
  return Object.fromEntries(Object.entries(deltas).map(([key, value]) => [key, value * scale]))
}

export function applyRelationshipEvent(inputState, inputEvent, preferences = {}) {
  const previous = normalizeRelationshipState(inputState)
  const event = normalizeCompanionEvent(inputEvent)
  const mode = ['growth-only', 'gentle-fluctuation', 'realistic'].includes(preferences.fluctuationMode)
    ? preferences.fluctuationMode
    : 'gentle-fluctuation'

  let deltas = POSITIVE_DELTAS[event.type] || NEGATIVE_DELTAS[event.type] || {}
  if (PROTECTED_EVENTS.has(event.type)) deltas = {}
  if (Object.values(deltas).some(value => value < 0)) {
    if (mode === 'growth-only') deltas = Object.fromEntries(Object.entries(deltas).filter(([, value]) => value > 0))
    else if (mode === 'gentle-fluctuation') deltas = scaleDeltas(deltas, 0.35)
  } else {
    const count = Math.max(0, Number(preferences.recentSameTypeCount) || 0)
    const repeatSensitive = ['touch.accepted', 'gift.received', 'chat.completed'].includes(event.type)
    if (repeatSensitive && count > 0) deltas = scaleDeltas(deltas, 1 / (1 + count * 0.65))
  }

  const candidate = { ...previous, updatedAt: event.timestamp }
  for (const dimension of DIMENSIONS) candidate[dimension] = previous[dimension] + Number(deltas[dimension] || 0)
  candidate.keyEventCount = previous.keyEventCount + Number(deltas.keyEventCount || (KEY_EVENTS.has(event.type) ? 1 : 0))
  candidate.trend = PROTECTED_EVENTS.has(event.type)
    ? previous.trend
    : Object.values(deltas).some(value => value < 0) ? 'space' : Object.values(deltas).some(value => value > 0) ? 'closer' : previous.trend
  const state = normalizeRelationshipState(candidate)
  const change = {}
  for (const dimension of DIMENSIONS) change[dimension] = Number((state[dimension] - previous[dimension]).toFixed(4))
  if (state.keyEventCount !== previous.keyEventCount) change.keyEventCount = state.keyEventCount - previous.keyEventCount
  return { accepted: true, eventId: event.id, eventType: event.type, state, change }
}

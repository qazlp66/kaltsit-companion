import { normalizeCompanionEvent } from './companion-event.js'
import { normalizeEmotionState } from './emotion-state.js'

const DELTAS = Object.freeze({
  'care.received': { valence: 4, security: 5 },
  'chat.completed': { valence: 2, arousal: 1, fatigue: 1 },
  'voice.completed': { valence: 3, arousal: 3, fatigue: 2 },
  'touch.accepted': { valence: 4, arousal: 4, security: 2 },
  'task.completed': { valence: 3, arousal: 2, fatigue: 3 },
  'task.failed': { valence: -4, arousal: 2, security: -2, fatigue: 4 },
  'rest.completed': { valence: 1, arousal: -4, security: 2, fatigue: -18 },
  'intimacy.accepted': { valence: 5, arousal: 5, security: 4, fatigue: 2 },
  'conflict.explicit': { valence: -7, arousal: 7, security: -8 },
  'conflict.repaired': { valence: 4, arousal: -2, security: 8 }
})

export function applyEmotionEvent(inputState, inputEvent) {
  const previous = normalizeEmotionState(inputState)
  const event = normalizeCompanionEvent(inputEvent)
  const delta = DELTAS[event.type] || {}
  const state = normalizeEmotionState({
    ...previous,
    ...Object.fromEntries(['valence', 'arousal', 'security', 'fatigue'].map(key => [key, previous[key] + Number(delta[key] || 0)])),
    updatedAt: event.timestamp
  })
  return { accepted: true, eventId: event.id, state, change: Object.fromEntries(['valence', 'arousal', 'security', 'fatigue'].map(key => [key, state[key] - previous[key]])) }
}

export function decayEmotion(inputState, now = new Date()) {
  const state = normalizeEmotionState(inputState)
  const start = new Date(state.updatedAt || now).getTime()
  const end = new Date(now).getTime()
  const hours = Math.max(0, (end - start) / 3_600_000)
  const remaining = Math.pow(0.5, hours / 6)
  const values = {}
  for (const key of ['valence', 'arousal', 'security', 'fatigue']) values[key] = state.baseline[key] + (state[key] - state.baseline[key]) * remaining
  return normalizeEmotionState({ ...state, ...values, updatedAt: new Date(end).toISOString() })
}

export function emotionPresentationSummary(inputState) {
  const state = normalizeEmotionState(inputState)
  const energy = Math.round(Math.max(0, Math.min(100, 100 - state.fatigue)))
  const tone = state.fatigue >= 70 ? '疲惫但稳定' : state.valence >= 70 ? '温和愉悦' : state.valence < 40 ? '低落克制' : state.arousal >= 65 ? '专注活跃' : '平静'
  const expression = state.security < 35 ? 'guarded' : state.valence >= 70 ? 'soft' : state.valence < 40 ? 'concerned' : 'neutral'
  return { tone, energy, expression }
}

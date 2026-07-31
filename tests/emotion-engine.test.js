import test from 'node:test'
import assert from 'node:assert/strict'
import { applyEmotionEvent, decayEmotion, emotionPresentationSummary } from '../src/core/emotion-engine.js'
import { normalizeEmotionState } from '../src/core/emotion-state.js'

test('emotion state clamps composite dimensions and preserves independent axes', () => {
  const input = { valence: 200, arousal: -5, security: 61, fatigue: 101, baseline: { valence: 55, arousal: 30, security: 60, fatigue: 20 } }
  const original = structuredClone(input)
  const state = normalizeEmotionState(input)
  assert.deepEqual(input, original)
  assert.deepEqual({ valence: state.valence, arousal: state.arousal, security: state.security, fatigue: state.fatigue }, { valence: 100, arousal: 0, security: 61, fatigue: 100 })
})

test('chat, voice, touch, task failure, rest and intimacy update only bounded rule dimensions', () => {
  const base = normalizeEmotionState({ valence: 50, arousal: 40, security: 60, fatigue: 20 })
  const types = ['chat.completed', 'voice.completed', 'touch.accepted', 'task.failed', 'rest.completed', 'intimacy.accepted']
  for (const type of types) {
    const next = applyEmotionEvent(base, { id: type, type, source: 'system', scope: 'daily', timestamp: '2026-07-26T12:00:00Z' }).state
    assert.notDeepEqual(next, base, type)
    for (const key of ['valence', 'arousal', 'security', 'fatigue']) assert.ok(next[key] >= 0 && next[key] <= 100)
  }
})

test('emotion decay approaches each baseline without overwriting a composite state', () => {
  const state = normalizeEmotionState({ valence: 90, arousal: 80, security: 40, fatigue: 70, baseline: { valence: 55, arousal: 35, security: 60, fatigue: 25 }, updatedAt: '2026-07-26T10:00:00Z' })
  const next = decayEmotion(state, '2026-07-26T12:00:00Z')
  assert.ok(next.valence < state.valence && next.valence > 55)
  assert.ok(next.arousal < state.arousal && next.arousal > 35)
  assert.ok(next.security > state.security && next.security < 60)
  assert.ok(next.fatigue < state.fatigue && next.fatigue > 25)
})

test('presentation summary is finite and makes no permanent personality claim', () => {
  const summary = emotionPresentationSummary({ valence: 35, arousal: 25, security: 70, fatigue: 85 })
  assert.deepEqual(Object.keys(summary).sort(), ['energy', 'expression', 'tone'])
  assert.doesNotMatch(JSON.stringify(summary), /人格|永远|永久/)
})

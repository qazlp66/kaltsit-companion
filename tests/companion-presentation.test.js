import test from 'node:test'
import assert from 'node:assert/strict'
import { companionPresentation } from '../src/core/companion-presentation.js'
import { reducePetMotion } from '../src/core/pet-motion-state.js'
import { miniMaxOptionsForPresentation } from '../src/main/minimax-speech-stream.js'

test('relationship and composite emotion map to bounded text, TTS, expression and motion output', () => {
  const value = companionPresentation({
    relationship: { affection: 80, love: 72, security: 70, boundary: 70, keyEventCount: 2 },
    emotion: { valence: 78, arousal: 62, security: 75, fatigue: 25 },
    expression: { closeness: 80, crossMode: 'isolated' }
  })
  assert.match(value.tone, /温和|亲密/)
  assert.ok(value.tts.speed >= 0.8 && value.tts.speed <= 1.2)
  assert.ok(['happy', 'calm', 'sad', 'angry', 'fearful', 'surprised'].includes(value.tts.emotion))
  assert.ok(['soft', 'neutral', 'concerned', 'guarded'].includes(value.expression))
  assert.ok(['idle', 'proactive', 'touch'].includes(value.motion))
  assert.deepEqual(miniMaxOptionsForPresentation(value), value.tts)
})

test('task phases override companion motion and safety notices suppress intimate styling', () => {
  const state = { relationship: { affection: 90, love: 90, possessiveness: 100, desire: 100 }, emotion: { valence: 90, arousal: 90 }, expression: { crossMode: 'shared', adultLeakageEnabled: true } }
  assert.equal(companionPresentation({ ...state, taskPhase: 'thinking' }).motion, 'thinking')
  assert.equal(companionPresentation({ ...state, taskPhase: 'tool' }).motion, 'tool')
  assert.equal(companionPresentation({ ...state, noticeType: 'privacy' }).motion, 'idle')
  assert.equal(companionPresentation({ ...state, noticeType: 'error' }).motion, 'error')
})

test('pet motion reducer keeps tool, thinking and speaking above companion gestures', () => {
  assert.equal(reducePetMotion({ current: 'tool' }, { type: 'interaction.touch' }).current, 'tool')
  assert.equal(reducePetMotion({ current: 'speaking' }, { type: 'companion.soft' }).current, 'speaking')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeProactivePreferences, shouldSpeakProactive } from '../src/core/proactive-preferences.js'

test('proactive preferences default to enabled text and explicit voice off', () => {
  assert.deepEqual(normalizeProactivePreferences(), {
    enabled: true,
    voice: false,
    cooldownMinutes: 90,
    dailyLimit: 6
  })
})

test('proactive preferences clamp unsafe scheduler values', () => {
  assert.deepEqual(normalizeProactivePreferences({ enabled: 0, voice: 1, cooldownMinutes: 1, dailyLimit: 99 }), {
    enabled: false,
    voice: true,
    cooldownMinutes: 15,
    dailyLimit: 12
  })
})

test('proactive speech requires both proactive voice and TTS but not background microphone', () => {
  assert.equal(shouldSpeakProactive({ proactiveVoice: true, speakerEnabled: true, backgroundVoice: false }), true)
  assert.equal(shouldSpeakProactive({ proactiveVoice: false, speakerEnabled: true, backgroundVoice: true }), false)
  assert.equal(shouldSpeakProactive({ proactiveVoice: true, speakerEnabled: false, backgroundVoice: true }), false)
})

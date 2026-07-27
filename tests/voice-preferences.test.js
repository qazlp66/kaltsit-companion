import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeVoicePreferences } from '../src/core/voice-preferences.js'

test('voice customization clamps ASR, interruption and TTS controls', () => {
  assert.deepEqual(normalizeVoicePreferences({ silenceMs: 1, prerollMs: 9999, noiseGate: 1, bargeIn: 0, bargeThreshold: 0, speed: 9, pitch: -99, volume: 9, progressSpeech: 'bad' }), {
    silenceMs: 300, prerollMs: 800, noiseGate: 0.08, bargeIn: false, bargeThreshold: 0.008, speed: 1.2, pitch: -6, volume: 1.5, progressSpeech: 'final-only'
  })
})

test('voice customization provides recommended defaults', () => {
  assert.deepEqual(normalizeVoicePreferences(), { silenceMs: 1100, prerollMs: 450, noiseGate: 0.018, bargeIn: true, bargeThreshold: 0.012, speed: 0.98, pitch: 0, volume: 1, progressSpeech: 'final-only' })
})

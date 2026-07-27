import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRealtimeSessionConfig, realtimeCredentialsFromEnv } from '../src/main/realtime-config.js'

test('Realtime Mini hybrid session accepts audio but returns text only', () => {
  const config = buildRealtimeSessionConfig({ model: 'gpt-realtime-2.1-mini', instructions: 'brief', voicePreferences: { silenceMs: 1150, noiseGate: 0.024, prerollMs: 620 } })
  assert.equal(config.type, 'session.update')
  assert.deepEqual(config.session.output_modalities, ['text'])
  assert.equal(config.session.model, 'gpt-realtime-2.1-mini')
  assert.equal(config.session.audio.input.transcription.model, 'gpt-4o-transcribe')
  assert.equal(config.session.audio.input.transcription.language, 'zh')
  assert.match(config.session.audio.input.transcription.prompt, /凯尔希/)
  assert.equal(config.session.audio.input.turn_detection.type, 'server_vad')
  assert.equal(config.session.audio.input.turn_detection.threshold, 0.6)
  assert.equal(config.session.audio.input.turn_detection.prefix_padding_ms, 620)
  assert.equal(config.session.audio.input.turn_detection.silence_duration_ms, 1150)
  assert.equal(JSON.stringify(config).includes('voice'), false)
})

test('Realtime credentials are collected from main-process environment only', () => {
  const entries = realtimeCredentialsFromEnv({
    OPENAI_REALTIME_API_KEYS: ' first-key,second-key, first-key ',
    OPENAI_API_KEY: 'fallback-key'
  })
  assert.deepEqual(entries.map(item => item.secret), ['first-key', 'second-key', 'fallback-key'])
  assert.deepEqual(entries.map(item => item.priority), [0, 1, 2])
})

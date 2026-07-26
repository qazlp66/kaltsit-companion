import test from 'node:test'
import assert from 'node:assert/strict'
import { createAudioTurnDetector } from '../src/core/audio-turn.js'

test('audio turn detector submits only after speech followed by sustained silence', () => {
  const vad = createAudioTurnDetector({ threshold: 0.02, minSpeechMs: 250, silenceMs: 800 })
  assert.equal(vad.update(0.005, 0).shouldSubmit, false)
  assert.equal(vad.update(0.04, 100).shouldSubmit, false)
  assert.equal(vad.update(0.05, 400).hasSpeech, true)
  assert.equal(vad.update(0.006, 900).shouldSubmit, false)
  assert.equal(vad.update(0.004, 1700).shouldSubmit, true)
})

test('audio turn detector does not submit an entirely silent recording', () => {
  const vad = createAudioTurnDetector({ threshold: 0.02, minSpeechMs: 250, silenceMs: 800 })
  vad.update(0.001, 0)
  const result = vad.update(0.001, 5000)
  assert.equal(result.hasSpeech, false)
  assert.equal(result.shouldSubmit, false)
})

test('audio turn detector resets an interrupted pre-speech candidate', () => {
  const vad = createAudioTurnDetector({ threshold: 0.02, minSpeechMs: 100, silenceMs: 200 })
  assert.equal(vad.update(0.04, 0).hasSpeech, false)
  assert.equal(vad.update(0.001, 50).hasSpeech, false)
  assert.equal(vad.update(0.04, 1000).hasSpeech, false)
  assert.equal(vad.update(0.04, 1100).hasSpeech, true)
})

test('audio turn detector can be reset between conversation turns', () => {
  const vad = createAudioTurnDetector({ threshold: 0.02, minSpeechMs: 100, silenceMs: 200 })
  vad.update(0.04, 0)
  vad.update(0.04, 150)
  assert.equal(vad.update(0.001, 400).shouldSubmit, true)
  vad.reset()
  assert.equal(vad.update(0.001, 1000).hasSpeech, false)
})

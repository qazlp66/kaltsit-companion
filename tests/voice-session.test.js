import test from 'node:test'
import assert from 'node:assert/strict'
import { reduceVoiceSession } from '../src/core/voice-session.js'

test('voice call cycles listening to thinking to speaking and back', () => {
  let state = reduceVoiceSession(undefined, { type: 'start' })
  assert.equal(state.phase, 'listening')
  state = reduceVoiceSession(state, { type: 'transcript.final', text: '博士在吗' })
  assert.equal(state.phase, 'thinking')
  assert.equal(state.transcript, '博士在吗')
  state = reduceVoiceSession(state, { type: 'response.ready', text: '我在。' })
  assert.equal(state.phase, 'speaking')
  state = reduceVoiceSession(state, { type: 'speech.ended' })
  assert.equal(state.phase, 'listening')
})

test('barge-in interrupts speech and resumes listening', () => {
  const speaking = { phase: 'speaking', active: true, transcript: '', response: '继续说', turn: 2, error: null }
  const state = reduceVoiceSession(speaking, { type: 'barge-in' })
  assert.equal(state.phase, 'listening')
  assert.equal(state.interruptSpeech, true)
})

test('stop and recoverable errors do not leave microphone active', () => {
  const error = reduceVoiceSession(undefined, { type: 'error', message: 'mic denied' })
  assert.equal(error.phase, 'error')
  assert.equal(error.active, false)
  assert.equal(reduceVoiceSession(error, { type: 'stop' }).phase, 'idle')
})

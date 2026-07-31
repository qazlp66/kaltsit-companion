import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const appSource = await readFile(new URL('../src/chat/app.js', import.meta.url), 'utf8')
const supportedVoiceEvents = new Set([
  'start',
  'transcript.interim',
  'transcript.final',
  'response.ready',
  'speech.ended',
  'barge-in',
  'error',
  'stop'
])

test('chat renderer only dispatches events supported by the voice state machine', () => {
  const dispatched = [...appSource.matchAll(/updateVoice\(\{\s*type:\s*['"]([^'"]+)['"]/g)].map(match => match[1])
  assert.ok(dispatched.length > 0)
  assert.deepEqual([...new Set(dispatched.filter(type => !supportedVoiceEvents.has(type)))], [])
})

test('chat renderer keeps provider keys in main and supports realtime Turbo output plus local barge-in', () => {
  assert.match(appSource, /createRealtimeSession/)
  assert.match(appSource, /new RTCPeerConnection/)
  assert.match(appSource, /response\.cancel/)
  assert.match(appSource, /startSpeechStream/)
  assert.match(appSource, /createPcmStreamPlayer/)
  assert.match(appSource, /startBargeInCapture/)
  assert.match(appSource, /startBargeRecorder/)
  assert.doesNotMatch(appSource, /bargeChunks\.shift\(/, 'MediaRecorder WebM chunks must never be trimmed or concatenated after dropping the container header')
  assert.match(appSource, /stopPlayback\(\{ preserveBargeIn: true \}\)/)
  assert.match(appSource, /synthesizeSpeech/)
  assert.doesNotMatch(appSource, /OPENAI_API_KEY|OPENAI_REALTIME_API_KEY|MINIMAX_API_KEY/)
})

test('local VAD uses persisted silence and noise-gate preferences instead of hard-coded values', () => {
  assert.match(appSource, /createListeningVad\(preferences\s*=\s*workspacePreferences\)/)
  assert.match(appSource, /silenceMs:\s*preferences\?\.voice\?\.silenceMs/)
  assert.match(appSource, /threshold:\s*preferences\?\.voice\?\.noiseGate/)
  assert.match(appSource, /vad\s*=\s*createListeningVad\(workspacePreferences\)/)
  assert.doesNotMatch(appSource, /const vad = createAudioTurnDetector\(\{ threshold: 0\.012, minSpeechMs: 240, silenceMs: 700/)
})

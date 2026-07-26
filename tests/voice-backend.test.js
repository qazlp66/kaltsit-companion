import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { extensionForMime, normalizeTranscriptionText, resolveVoiceTools, selectTranscriptionModel, validateAudioPayload } from '../src/main/voice-backend.js'

test('voice backend maps browser audio MIME types to safe file extensions', () => {
  assert.equal(extensionForMime('audio/webm;codecs=opus'), '.webm')
  assert.equal(extensionForMime('audio/ogg;codecs=opus'), '.ogg')
  assert.equal(extensionForMime('audio/wav'), '.wav')
  assert.equal(extensionForMime('application/octet-stream'), '.webm')
})

test('voice backend discovers Hermes Python and Edge TTS on Windows', () => {
  const localAppData = 'C:\\Users\\gxy\\AppData\\Local'
  const expectedPython = join(localAppData, 'hermes', 'hermes-agent', 'venv', 'Scripts', 'python.exe')
  const expectedEdge = join(localAppData, 'hermes', 'hermes-agent', 'venv', 'Scripts', 'edge-tts.exe')
  const found = resolveVoiceTools({ localAppData, existsSync: path => [expectedPython, expectedEdge].includes(path) })
  assert.equal(found.python, expectedPython)
  assert.equal(found.edgeTts, expectedEdge)
})

test('voice backend rejects empty and oversized microphone payloads', () => {
  assert.throws(() => validateAudioPayload(Buffer.alloc(0)), /empty/i)
  assert.throws(() => validateAudioPayload(Buffer.alloc(10 * 1024 * 1024 + 1)), /too large/i)
  assert.equal(validateAudioPayload(Buffer.alloc(1024)).length, 1024)
})

test('voice transcription preserves Chinese text and repairs the configured persona name', () => {
  assert.equal(normalizeTranscriptionText(' 开尔西博士正在罗德岛 '), '凯尔希博士正在罗德岛')
  assert.equal(normalizeTranscriptionText('今天测试语音识别'), '今天测试语音识别')
})

test('voice backend prefers a complete local small model and safely falls back to base', () => {
  assert.equal(selectTranscriptionModel('models', path => /small[\\/]model\.bin$/.test(path)), 'small')
  assert.equal(selectTranscriptionModel('models', () => false), 'base')
})

test('persistent Whisper worker uses deterministic Chinese decoding without prompt injection', async () => {
  const source = await readFile(new URL('../scripts/transcribe_worker.py', import.meta.url), 'utf8')
  assert.match(source, /initial_prompt=request\.get\("initial_prompt"\) or None/)
  assert.match(source, /temperature=0/)
  assert.doesNotMatch(source, /initial_prompt=request\.get\("initial_prompt"\) or "凯尔希/)
  assert.doesNotMatch(source, /hotwords=/)
  assert.match(source, /ensure_ascii=True/)
})

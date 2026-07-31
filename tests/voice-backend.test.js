import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { extensionForMime, inferSpeechProsody, isCompleteTranscriptionModel, normalizeTranscriptionText, resolveVoiceTools, selectTranscriptionModel, validateAudioPayload } from '../src/main/voice-backend.js'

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

test('speech prosody uses restrained but audible character emotions from full intent', () => {
  assert.deepEqual(inferSpeechProsody('博士，任务完成了。我很高兴你平安回来。'), { emotion: 'happy', speed: 1, pitch: 1, vol: 1.03 })
  assert.deepEqual(inferSpeechProsody('警告。立刻停下，这会危及你的生命。'), { emotion: 'angry', speed: 0.94, pitch: -2, vol: 1.08 })
  assert.deepEqual(inferSpeechProsody('我很遗憾。她已经离开了。'), { emotion: 'sad', speed: 0.9, pitch: -2, vol: 0.96 })
  assert.deepEqual(inferSpeechProsody('辛苦了，先休息。我会留在这里。'), { emotion: 'auto', speed: 0.93, pitch: -1, vol: 0.99 })
  assert.deepEqual(inferSpeechProsody('开始分析当前任务。'), { emotion: 'auto', speed: 0.97, pitch: 0, vol: 1 })
})

test('voice backend rejects Git LFS pointer stubs and prefers a complete local model', () => {
  const files = new Map([
    ['models\\small\\config.json', 1000],
    ['models\\small\\model.bin', 250_000_000],
    ['models\\base\\config.json', 1000],
    ['models\\base\\model.bin', 134]
  ])
  const statSync = path => ({ isFile: () => files.has(path), size: files.get(path) || 0 })
  assert.equal(isCompleteTranscriptionModel('models\\small', statSync), true)
  assert.equal(isCompleteTranscriptionModel('models\\base', statSync), false)
  assert.equal(selectTranscriptionModel('models', statSync), 'small')
  assert.equal(selectTranscriptionModel('models', () => { throw new Error('missing') }), null)
})

test('persistent Whisper worker uses deterministic Chinese decoding without prompt injection', async () => {
  const source = await readFile(new URL('../scripts/transcribe_worker.py', import.meta.url), 'utf8')
  assert.match(source, /initial_prompt=request\.get\("initial_prompt"\) or None/)
  assert.match(source, /temperature=0/)
  assert.doesNotMatch(source, /initial_prompt=request\.get\("initial_prompt"\) or "凯尔希/)
  assert.doesNotMatch(source, /hotwords=/)
  assert.match(source, /ensure_ascii=True/)
})

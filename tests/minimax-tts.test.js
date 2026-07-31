import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { VoiceBackend, inferSpeechProsody, minimaxConfigFromEnv } from '../src/main/voice-backend.js'

test('speech prosody uses restrained character emotion and gentle care curves', () => {
  assert.deepEqual(inferSpeechProsody('太好了，欢迎回来。'), { emotion: 'happy', speed: 1, pitch: 1, vol: 1.03 })
  assert.deepEqual(inferSpeechProsody('辛苦了，别怕。'), { emotion: 'auto', speed: 0.93, pitch: -1, vol: 0.99 })
  assert.equal(inferSpeechProsody('今天继续工作。').emotion, 'auto')
})

test('MiniMax config normalizes the official endpoint without exposing the key', () => {
  const config = minimaxConfigFromEnv({
    MINIMAX_CN_API_KEY: 'secret-key',
    MINIMAX_BASE_URL: 'https://api.minimaxi.com/v1'
  })
  assert.equal(config.endpoint, 'https://api.minimaxi.com/v1/t2a_v2')
  assert.equal(config.wsEndpoint, 'wss://api.minimaxi.com/ws/v1/t2a_v2')
  assert.equal(config.model, 'speech-2.8-hd')
  assert.equal(config.realtimeModel, 'speech-2.8-turbo')
  assert.equal(config.voiceId, 'kaltsit_esperanta_cn_20260720')
  assert.doesNotMatch(JSON.stringify({ ...config, apiKey: undefined }), /secret-key/)
})

test('voice backend uses MiniMax cloned voice and persists returned MP3', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-minimax-'))
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return new Response(JSON.stringify({
      data: { audio: Buffer.from('ID3-real-audio').toString('hex') },
      base_resp: { status_code: 0, status_msg: 'success' },
      trace_id: 'trace-test'
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const backend = new VoiceBackend({
      userData: dir,
      root: dir,
      localAppData: dir,
      fetchImpl,
      env: { MINIMAX_CN_API_KEY: 'secret-key', MINIMAX_BASE_URL: 'https://api.minimaxi.com/v1' }
    })
    const result = await backend.synthesize('太好了，欢迎回来。')
    assert.equal(result.engine, 'minimax-speech-2.8-hd')
    assert.equal(result.voiceId, 'kaltsit_esperanta_cn_20260720')
    assert.equal((await readFile(new URL(result.url))).toString(), 'ID3-real-audio')
    const body = JSON.parse(calls[0].init.body)
    assert.equal(body.voice_setting.voice_id, 'kaltsit_esperanta_cn_20260720')
    assert.equal(body.voice_setting.emotion, 'happy')
    assert.equal(body.voice_setting.speed, 1)
    assert.equal(calls[0].init.headers.Authorization, 'Bearer secret-key')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('voice backend falls back to Edge when MiniMax request fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-minimax-fallback-'))
  const backend = new VoiceBackend({
    userData: dir,
    root: dir,
    localAppData: dir,
    fetchImpl: async () => new Response('{"base_resp":{"status_code":1004,"status_msg":"denied"}}', { status: 401 }),
    env: { MINIMAX_API_KEY: 'bad-key' },
    edgeSynthesizer: async (_text, output) => {
      const { writeFile } = await import('node:fs/promises')
      await writeFile(output, 'edge-audio')
    }
  })
  try {
    const result = await backend.synthesize('降级测试')
    assert.equal(result.engine, 'edge-tts')
    assert.equal((await readFile(new URL(result.url))).toString(), 'edge-audio')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

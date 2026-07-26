import test from 'node:test'
import assert from 'node:assert/strict'
import { OllamaVoiceClient } from '../src/main/ollama-voice-client.js'

test('local voice client requests a short conversational non-thinking reply', async () => {
  let request
  const client = new OllamaVoiceClient({
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) }
      return { ok: true, json: async () => ({ message: { content: '先休息一下，我陪着你' } }) }
    }
  })
  const reply = await client.chat([{ role: 'user', content: '我有点累' }])
  assert.equal(reply, '先休息一下，我陪着你。')
  assert.equal(request.url, 'http://127.0.0.1:11434/api/chat')
  assert.equal(request.body.stream, false)
  assert.equal(request.body.think, false)
  assert.equal(request.body.options.num_ctx, 8192)
  assert.equal(request.body.options.num_predict, 80)
  assert.deepEqual(request.body.options.stop, ['\n\n'])
})

test('local voice client exposes availability and rejects provider failures', async () => {
  const client = new OllamaVoiceClient({
    fetchImpl: async (_url, options = {}) => options.method === 'HEAD'
      ? { ok: true }
      : { ok: false, status: 503, text: async () => 'offline' }
  })
  assert.equal(await client.available(), true)
  await assert.rejects(() => client.chat([{ role: 'user', content: 'test' }]), /Ollama voice 503/)
})

test('local voice client bounds large memory prompts for realtime latency', async () => {
  let request
  const client = new OllamaVoiceClient({
    fetchImpl: async (_url, options) => {
      request = JSON.parse(options.body)
      return { ok: true, json: async () => ({ message: { content: '收到' } }) }
    }
  })
  const system = `角色开头-${'甲'.repeat(5000)}-最近记忆结尾`
  await client.chat([
    { role: 'system', content: system },
    { role: 'user', content: '你好' }
  ])
  assert.ok(request.messages[0].content.length <= 2400)
  assert.match(request.messages[0].content, /^角色开头-/)
  assert.match(request.messages[0].content, /最近记忆结尾$/)
})

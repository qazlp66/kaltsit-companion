import test from 'node:test'
import assert from 'node:assert/strict'
import { parseEnvText, HermesAgentClient, selectAgentModel } from '../src/main/hermes-agent-client.js'

test('env parser handles CRLF, quotes and values containing equals', () => {
  const env = parseEnvText('API_SERVER_KEY="abc=123"\r\nAPI_SERVER_PORT=8642\r\n# x\r\n')
  assert.equal(env.API_SERVER_KEY, 'abc=123')
  assert.equal(env.API_SERVER_PORT, '8642')
})

test('Agent API model selection uses a dedicated tool-capable route alias', () => {
  assert.equal(selectAgentModel('gpt-5.6-sol'), 'kaltsit-agent')
  assert.equal(selectAgentModel('openai/gpt-5.6-sol'), 'kaltsit-agent')
  assert.equal(selectAgentModel('hermes-agent'), 'kaltsit-agent')
})

test('agent client keeps credentials in main process and sends stable session key', async () => {
  let request
  const client = new HermesAgentClient({
    endpoint: 'http://127.0.0.1:8642', key: 'secret', sessionKey: 'kaltsit:doctor',
    fetchImpl: async (url, options) => {
      request = { url, options }
      return { ok: true, json: async () => ({ choices: [{ message: { content: '我在。' } }] }) }
    }
  })
  const text = await client.chat([{ role: 'user', content: '在吗' }])
  assert.equal(text, '我在。')
  assert.equal(request.options.headers.Authorization, 'Bearer secret')
  assert.equal(request.options.headers['X-Hermes-Session-Key'], 'kaltsit:doctor')
  assert.equal(JSON.parse(request.options.body).messages[0].content, '在吗')
})

test('agent client reports sanitized HTTP failures', async () => {
  const client = new HermesAgentClient({ endpoint: 'x', key: 'secret', fetchImpl: async () => ({ ok: false, status: 503, text: async () => 'upstream failed' }) })
  await assert.rejects(client.chat([{ role: 'user', content: 'x' }]), /503.*upstream failed/)
})

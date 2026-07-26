import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeAgentStreamPayload } from '../src/core/agent-stream-events.js'

test('normalizes text deltas without leaking provider wire format', () => {
  const events = normalizeAgentStreamPayload({ choices: [{ delta: { content: '你好，博士' } }] })
  assert.deepEqual(events, [{ type: 'text.delta', text: '你好，博士' }])
})

test('normalizes response and tool lifecycle events', () => {
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'response.started', response_id: 'resp-1' }), [
    { type: 'response.started', responseId: 'resp-1' }
  ])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'tool.started', tool_call_id: 'call-1', tool_name: 'terminal', arguments: { command: 'date' } }), [
    { type: 'tool.started', toolCallId: 'call-1', tool: 'terminal', summary: { command: 'date' }, retryable: false }
  ])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'tool.progress', tool_call_id: 'call-1', progress: '正在检查' }), [
    { type: 'tool.progress', toolCallId: 'call-1', progress: '正在检查' }
  ])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'tool.completed', tool_call_id: 'call-1', output: { ok: true } }), [
    { type: 'tool.completed', toolCallId: 'call-1', result: { ok: true }, retryable: false }
  ])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'tool.failed', tool_call_id: 'call-1', error: '失败', retryable: true }), [
    { type: 'tool.failed', toolCallId: 'call-1', error: '失败', retryable: true }
  ])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'response.completed', response_id: 'resp-1' }), [
    { type: 'response.completed', responseId: 'resp-1' }
  ])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'response.error', error: '上游失败' }), [
    { type: 'response.error', error: '上游失败' }
  ])
})

test('redacts credentials and bounds tool summaries', () => {
  const secret = 'sk-' + 'x'.repeat(80)
  const long = 'a'.repeat(5000)
  const [event] = normalizeAgentStreamPayload({
    type: 'tool.started', tool_call_id: 'call-2', tool_name: 'web',
    arguments: { Authorization: `Bearer ${secret}`, api_key: secret, query: long, nested: { password: 'hello' } }
  })
  const encoded = JSON.stringify(event)
  assert.doesNotMatch(encoded, /sk-x/)
  assert.doesNotMatch(encoded, /hello/)
  assert.ok(encoded.length < 1500)
})

test('ignores malformed and unknown provider events', () => {
  assert.deepEqual(normalizeAgentStreamPayload(null), [])
  assert.deepEqual(normalizeAgentStreamPayload({ type: 'provider.private.internal', token: 'secret' }), [])
})

test('normalizes Hermes OpenAI-compatible terminal error chunks', () => {
  assert.deepEqual(normalizeAgentStreamPayload({
    choices: [{ delta: {}, finish_reason: 'error' }],
    error: { message: 'HTTP 401: Model unavailable' },
    hermes: { failed: true }
  }), [{ type: 'response.error', error: 'HTTP 401: Model unavailable' }])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { HermesAgentClient, parseEnvText } from '../src/main/hermes-agent-client.js'

function createMockStream(chunks) {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    }
  })
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

test('chatStream yields text deltas from SSE lines', async () => {
  const fetchImpl = async () => createMockStream([
    'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"，博士"}}]}\n\n',
    'data: [DONE]\n\n'
  ])
  const client = new HermesAgentClient({ key: 'test-key', fetchImpl })
  const deltas = []
  for await (const delta of client.chatStream([{ role: 'user', content: '测试' }])) {
    deltas.push(delta)
  }
  assert.deepEqual(deltas, ['你好', '，博士'])
})

test('chatEventStream yields normalized response and tool lifecycle events', async () => {
  const fetchImpl = async () => createMockStream([
    'data: {"type":"response.started","response_id":"r1"}\n\n',
    'data: {"type":"tool.started","tool_call_id":"c1","tool_name":"terminal","arguments":{"command":"date"}}\n\n',
    'data: {"type":"tool.completed","tool_call_id":"c1","output":{"ok":true}}\n\n',
    'data: {"choices":[{"delta":{"content":"完成"}}]}\n\n',
    'data: {"type":"response.completed","response_id":"r1"}\n\n',
    'data: [DONE]\n\n'
  ])
  const client = new HermesAgentClient({ key: 'test-key', fetchImpl })
  const events = []
  for await (const event of client.chatEventStream([{ role: 'user', content: '检查' }])) events.push(event)
  assert.deepEqual(events.map(event => event.type), ['response.started', 'tool.started', 'tool.completed', 'text.delta', 'response.completed'])
  assert.equal(events[1].summary.command, 'date')
})

test('chatEventStream handles final unterminated SSE data and malformed lines', async () => {
  const fetchImpl = async () => createMockStream([
    'bad line\n',
    'data: not-json\n',
    'data: {"choices":[{"delta":{"content":"尾部"}}]}'
  ])
  const client = new HermesAgentClient({ key: 'test-key', fetchImpl })
  const events = []
  for await (const event of client.chatEventStream([])) events.push(event)
  assert.deepEqual(events, [{ type: 'text.delta', text: '尾部' }])
})

test('chatEventStream forwards caller cancellation to fetch', async () => {
  let seenSignal
  const controller = new AbortController()
  const client = new HermesAgentClient({
    key: 'test-key',
    fetchImpl: async (_url, options) => {
      seenSignal = options.signal
      controller.abort()
      throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    }
  })
  await assert.rejects(async () => { for await (const _ of client.chatEventStream([], { signal: controller.signal })) {} }, /aborted/i)
  assert.equal(seenSignal.aborted, true)
})

test('runEventStream uses structured Hermes run lifecycle endpoint', async () => {
  const calls = []
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options })
    if (url.endsWith('/v1/runs')) return new Response(JSON.stringify({ run_id: 'run-1', status: 'started' }), { status: 202, headers: { 'content-type': 'application/json' } })
    if (url.endsWith('/v1/runs/run-1/events')) return createMockStream([
      'data: {"event":"tool.started","run_id":"run-1","tool":"terminal","preview":"checking"}\n\n',
      'data: {"event":"tool.completed","run_id":"run-1","tool":"terminal","duration":0.2,"error":false}\n\n',
      'data: {"event":"run.completed","run_id":"run-1","output":"完成"}\n\n'
    ])
    throw new Error(`unexpected ${url}`)
  }
  const client = new HermesAgentClient({ endpoint: 'http://local', key: 'test-key', fetchImpl })
  const events = []
  for await (const event of client.runEventStream([{ role: 'system', content: 'sys' }, { role: 'user', content: '检查' }])) events.push(event)
  assert.deepEqual(events.map(event => event.type), ['response.started', 'tool.started', 'tool.completed', 'response.completed'])
  assert.equal(events.at(-1).text, '完成')
  const request = JSON.parse(calls[0].options.body)
  assert.equal(request.instructions, 'sys')
  assert.equal(request.input, '检查')
})

test('runEventStream stops active Hermes run when caller aborts', async () => {
  const calls = []
  const controller = new AbortController()
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options })
    if (url.endsWith('/v1/runs')) return new Response(JSON.stringify({ run_id: 'run-stop', status: 'started' }), { status: 202 })
    if (url.endsWith('/events')) {
      controller.abort()
      throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    }
    if (url.endsWith('/stop')) return new Response(JSON.stringify({ status: 'stopping' }), { status: 202 })
    throw new Error(`unexpected ${url}`)
  }
  const client = new HermesAgentClient({ endpoint: 'http://local', key: 'test-key', fetchImpl })
  await assert.rejects(async () => { for await (const _ of client.runEventStream([{ role: 'user', content: 'x' }], { signal: controller.signal })) {} }, /aborted/i)
  assert.ok(calls.some(call => call.url.endsWith('/v1/runs/run-stop/stop')))
})

test('chatStream propagates HTTP errors with sanitized detail', async () => {
  const fetchImpl = async () => new Response('Unauthorized', { status: 401 })
  const client = new HermesAgentClient({ key: 'secret-key', fetchImpl })
  await assert.rejects(
    async () => { for await (const _ of client.chatStream([])) {} },
    /401/
  )
})

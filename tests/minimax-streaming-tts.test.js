import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { MiniMaxSpeechStream, normalizeMiniMaxWsEndpoint } from '../src/main/minimax-speech-stream.js'

class FakeWebSocket extends EventEmitter {
  static OPEN = 1
  static last = null
  constructor(url, options) {
    super()
    this.url = url
    this.options = options
    this.readyState = 0
    this.sent = []
    FakeWebSocket.last = this
    queueMicrotask(() => {
      this.readyState = FakeWebSocket.OPEN
      this.emit('open')
      this.emitJson({ event: 'connected_success', base_resp: { status_code: 0 } })
    })
  }
  emitJson(value) { this.emit('message', Buffer.from(JSON.stringify(value))) }
  send(raw) {
    const value = JSON.parse(raw)
    this.sent.push(value)
    if (value.event === 'task_start') queueMicrotask(() => this.emitJson({ event: 'task_started', base_resp: { status_code: 0 } }))
    if (value.event === 'task_continue') queueMicrotask(() => this.emitJson({ event: 'task_continued', data: { audio: Buffer.from([1, 2, 3, 4]).toString('hex') }, base_resp: { status_code: 0 } }))
    if (value.event === 'task_finish') queueMicrotask(() => this.emitJson({ event: 'task_finished', is_final: true, base_resp: { status_code: 0 } }))
  }
  close() { this.readyState = 3 }
}

test('MiniMax websocket endpoint is normalized from the REST base URL', () => {
  assert.equal(normalizeMiniMaxWsEndpoint('https://api.minimaxi.com/v1'), 'wss://api.minimaxi.com/ws/v1/t2a_v2')
})

test('MiniMax Turbo websocket streams PCM without exposing credentials', async () => {
  const chunks = []
  const client = new MiniMaxSpeechStream({
    apiKey: 'secret-key',
    endpoint: 'wss://api.minimaxi.com/ws/v1/t2a_v2',
    model: 'speech-2.8-turbo',
    voiceId: 'kaltsit-test',
    WebSocketImpl: FakeWebSocket
  })
  const stream = client.start('博士，测试。', { emotion: 'angry', onChunk: chunk => chunks.push(chunk) })
  const result = await stream.promise
  assert.equal(result.engine, 'minimax-speech-2.8-turbo')
  assert.equal(result.format, 'pcm_s16le')
  assert.equal(result.bytes, 4)
  assert.deepEqual(Buffer.concat(chunks), Buffer.from([1, 2, 3, 4]))
  assert.equal(FakeWebSocket.last.sent.find(value => value.event === 'task_start').voice_setting.emotion, 'angry')
  assert.doesNotMatch(JSON.stringify(result), /secret-key/)
})

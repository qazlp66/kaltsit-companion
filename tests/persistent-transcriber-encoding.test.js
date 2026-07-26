import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { PersistentTranscriber } from '../src/main/persistent-transcriber.js'

function fakeWorkerWithSplitUtf8() {
  const child = new EventEmitter()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.stdin = new PassThrough()
  child.killed = false
  child.kill = () => { child.killed = true }
  queueMicrotask(() => child.stdout.write('{"type":"ready","ok":true}\n'))
  child.stdin.on('data', chunk => {
    const request = JSON.parse(String(chunk))
    const bytes = Buffer.from(JSON.stringify({ id: request.id, ok: true, text: '中文识别正常', language: 'zh', duration: 1 }) + '\n')
    const split = bytes.indexOf(Buffer.from('中')) + 1
    child.stdout.write(bytes.subarray(0, split))
    child.stdout.write(bytes.subarray(split))
  })
  return child
}

test('persistent transcriber preserves UTF-8 split across pipe chunks', async () => {
  const transcriber = new PersistentTranscriber({
    python: 'python', script: 'worker.py', modelDir: 'models', model: 'small',
    spawnImpl: () => fakeWorkerWithSplitUtf8(), startupTimeoutMs: 1000, turnTimeoutMs: 1000
  })
  const result = await transcriber.transcribe('audio.webm', 'zh')
  assert.equal(result.text, '中文识别正常')
  transcriber.dispose()
})

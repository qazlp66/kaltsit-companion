import test from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { HermesBridgeServer } from '../src/main/hermes-bridge-server.js'

function open(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    socket.once('open', () => resolve(socket))
    socket.once('error', reject)
  })
}

function nextMessage(socket) {
  return new Promise(resolve => socket.once('message', data => resolve(JSON.parse(data.toString()))))
}

test('bridge authenticates handshake and forwards only normalized events', async t => {
  const received = []
  const server = new HermesBridgeServer({ token: 'secret-token', onEvent: event => received.push(event) })
  const address = await server.start(0)
  t.after(() => server.stop())
  const socket = await open(`ws://127.0.0.1:${address.port}`)
  t.after(() => socket.close())
  socket.send(JSON.stringify({ type: 'hello', protocol: 1, token: 'secret-token' }))
  assert.equal((await nextMessage(socket)).type, 'welcome')
  socket.send(JSON.stringify({
    type: 'event',
    event: { id: 'evt-1', type: 'tool.started', timestamp: 123, payload: { tool: 'terminal', message: 'private' } }
  }))
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.deepEqual(received.at(-1), {
    eventId: 'evt-1',
    type: 'tool.started',
    timestamp: 123,
    tool: 'terminal'
  })
})

test('bridge rejects an invalid token', async t => {
  const server = new HermesBridgeServer({ token: 'right-token' })
  const address = await server.start(0)
  t.after(() => server.stop())
  const socket = await open(`ws://127.0.0.1:${address.port}`)
  socket.send(JSON.stringify({ type: 'hello', protocol: 1, token: 'wrong-token' }))
  const code = await new Promise(resolve => socket.once('close', resolve))
  assert.equal(code, 4001)
})

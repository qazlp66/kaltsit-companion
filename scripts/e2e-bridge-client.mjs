import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import WebSocket from 'ws'

const descriptorPath = join(process.env.LOCALAPPDATA, 'KaltsitCompanion', 'bridge.json')

async function waitDescriptor() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const data = JSON.parse(await readFile(descriptorPath, 'utf8'))
      if (data.protocol === 1 && data.host === '127.0.0.1' && data.port && data.token) return data
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  throw new Error('Bridge descriptor did not appear')
}

const descriptor = await waitDescriptor()
const socket = new WebSocket(`ws://${descriptor.host}:${descriptor.port}`)
await new Promise((resolve, reject) => {
  socket.once('open', resolve)
  socket.once('error', reject)
})
socket.send(JSON.stringify({ type: 'hello', protocol: 1, token: descriptor.token }))
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Handshake timeout')), 3000)
  socket.on('message', raw => {
    const message = JSON.parse(raw.toString())
    if (message.type === 'welcome' && message.protocol === 1) {
      clearTimeout(timer)
      resolve()
    }
  })
})

const stamp = Date.now()
socket.send(JSON.stringify({
  type: 'event',
  event: { type: 'agent.reasoning', eventId: `e2e-reason-${stamp}`, timestamp: stamp, model: 'e2e-model' }
}))
socket.send(JSON.stringify({
  type: 'event',
  event: { type: 'response.completed', eventId: `e2e-complete-${stamp}`, timestamp: stamp + 1, durationMs: 1200 }
}))
await new Promise(resolve => setTimeout(resolve, 900))
socket.close()
await new Promise(resolve => socket.once('close', resolve))
await new Promise(resolve => setTimeout(resolve, 900))
console.log('bridge e2e completed')

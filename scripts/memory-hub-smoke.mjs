import fs from 'node:fs/promises'
import { WebSocket } from 'ws'

const port = Number(process.env.KALTSIT_CDP_PORT || 9333)
const deadline = Date.now() + 15000
let targets = []
while (Date.now() < deadline) {
  try {
    targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json())
    if (targets.length) break
  } catch {}
  await new Promise(resolve => setTimeout(resolve, 300))
}
const target = targets.find(item => item.type === 'page' && item.webSocketDebuggerUrl)
if (!target) throw new Error('Electron renderer CDP target unavailable')

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.once('open', resolve)
  ws.once('error', reject)
})
let nextId = 0
const pending = new Map()
ws.on('message', raw => {
  const message = JSON.parse(String(raw))
  if (!message.id || !pending.has(message.id)) return
  const { resolve, reject } = pending.get(message.id)
  pending.delete(message.id)
  if (message.error) reject(new Error(message.error.message))
  else resolve(message.result)
})
function evaluate(expression) {
  const id = ++nextId
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

const statusResult = await evaluate('window.companion.getMemoryHubStatus()')
const writeResult = await evaluate('window.companion.sendChat("两个端都记住：桌宠IPC共享测试标记是银杏83")')
const surfaceResult = await evaluate('({hasStatusMethod: typeof window.companion.getMemoryHubStatus === "function", leakedToken: typeof window.COMPANION_MEMORY_HUB_TOKEN !== "undefined"})')
const status = statusResult.result?.value || {}
const confirmation = String(writeResult.result?.value || '')
const surface = surfaceResult.result?.value || {}
const report = {
  configured: status.configured === true,
  available: status.available === true,
  explicitWriteConfirmed: confirmation.includes('共享核心'),
  rendererHasStatusMethod: surface.hasStatusMethod === true,
  rendererTokenLeaked: surface.leakedToken === true,
}
await fs.mkdir(new URL('../artifacts/', import.meta.url), { recursive: true })
await fs.writeFile(new URL('../artifacts/memory-hub-smoke.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
ws.close()
console.log(JSON.stringify(report))
if (!report.configured || !report.available || !report.explicitWriteConfirmed || report.rendererTokenLeaked) process.exitCode = 1

import { WebSocket } from 'ws'
import { writeFile } from 'node:fs/promises'

class Cdp {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map() }
  async open() {
    this.ws = new WebSocket(this.url)
    await new Promise((resolve, reject) => { this.ws.once('open', resolve); this.ws.once('error', reject) })
    this.ws.on('message', raw => {
      const msg = JSON.parse(raw)
      if (!msg.id || !this.pending.has(msg.id)) return
      const { resolve, reject } = this.pending.get(msg.id)
      this.pending.delete(msg.id)
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
    })
    return this
  }
  call(method, params = {}) { return new Promise((resolve, reject) => { const id = ++this.id; this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })) }) }
  async eval(expression) {
    const out = await this.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description || out.exceptionDetails.text)
    return out.result.value
  }
  close() { this.ws.close() }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const targets = () => fetch('http://127.0.0.1:9333/json/list').then(response => response.json())
let chatTarget = (await targets()).find(target => target.url.endsWith('/chat/index.html'))
if (!chatTarget) {
  const petTarget = (await targets()).find(target => target.url.endsWith('/renderer/index.html'))
  if (!petTarget) throw new Error('pet target missing')
  const pet = await new Cdp(petTarget.webSocketDebuggerUrl).open()
  await pet.eval('window.companion.toggleChat()')
  pet.close()
  await sleep(900)
  chatTarget = (await targets()).find(target => target.url.endsWith('/chat/index.html'))
}
if (!chatTarget) throw new Error('chat target missing')
const chat = await new Cdp(chatTarget.webSocketDebuggerUrl).open()
const ttsPath = process.argv[2]
if (!ttsPath) throw new Error('usage: node scripts/asr-control-smoke.mjs <audio-file>')
const result = await chat.eval(`(async () => {
  for (let i = 0; i < 100 && !window.__kaltsitVoiceDebug?.capabilities(); i += 1) await new Promise(r => setTimeout(r, 100))
  const before = [...document.querySelectorAll('.message.user span')].map(n => n.textContent)
  const buffer = await fetch(${JSON.stringify(new URL(`file:///${ttsPath.replaceAll('\\', '/')}`).href)}).then(r => r.arrayBuffer())
  const type = ${JSON.stringify(ttsPath.toLowerCase().endsWith('.mp3') ? 'audio/mpeg' : (ttsPath.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/webm'))}
  const result = await window.companion.transcribeAudio(new Uint8Array(buffer), type)
  return { text: result.text, capabilities: window.__kaltsitVoiceDebug.capabilities(), state: window.__kaltsitVoiceDebug.state() }
})()`)
await writeFile('artifacts/asr-control-smoke.json', JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
chat.close()

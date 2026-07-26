import { WebSocket } from 'ws'
import { mkdir, writeFile } from 'node:fs/promises'

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
class Cdp {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map() }
  async open() { this.ws = new WebSocket(this.url); await new Promise((resolve, reject) => { this.ws.once('open', resolve); this.ws.once('error', reject) }); this.ws.on('message', raw => { const message = JSON.parse(raw); if (message.id && this.pending.has(message.id)) { const { resolve, reject } = this.pending.get(message.id); this.pending.delete(message.id); message.error ? reject(new Error(message.error.message)) : resolve(message.result) } }); return this }
  call(method, params = {}) { return new Promise((resolve, reject) => { const id = ++this.id; this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })) }) }
  async eval(expression) { const result = await this.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text); return result.result.value }
  close() { this.ws.close() }
}

const targets = () => fetch('http://127.0.0.1:9333/json/list').then(response => response.json())
let chatTarget
for (let index = 0; index < 60; index += 1) {
  const list = await targets().catch(() => [])
  chatTarget = list.find(target => target.url.endsWith('/chat/index.html'))
  if (chatTarget) break
  const petTarget = list.find(target => target.url.endsWith('/renderer/index.html'))
  if (petTarget) { const pet = await new Cdp(petTarget.webSocketDebuggerUrl).open(); await pet.eval('window.companion.toggleChat()'); pet.close() }
  await sleep(500)
}
if (!chatTarget) throw new Error('full chat target missing')
const chat = await new Cdp(chatTarget.webSocketDebuggerUrl).open()
await chat.eval(`(async()=>{await window.companion.setWorkspacePreferences({tools:{permissionProfile:'fully-auto'}});document.querySelector('#input').value='请使用真实系统工具检查当前机器磁盘空间，只做读取，并用一句中文汇总。';document.querySelector('#composer').requestSubmit();return true})()`)
for (let index = 0; index < 360; index += 1) {
  const done = await chat.eval(`Boolean(document.querySelector('#tool-timeline .tool-card.completed'))&&!document.querySelector('#messages .message.pending')&&[...document.querySelectorAll('#messages .message.assistant')].some(node=>node.textContent.includes('剩余'))`)
  if (done) break
  await sleep(500)
}
const report = await chat.eval(`({
  cards: [...document.querySelectorAll('#tool-timeline .tool-card')].map(card=>({tool:card.querySelector('strong')?.textContent,status:card.className,detail:card.querySelector('pre')?.textContent,elapsed:card.querySelector('small')?.textContent})),
  messages: [...document.querySelectorAll('#messages .message')].slice(-4).map(node=>node.textContent),
  toolStreamState: document.querySelector('#tool-stream-state').textContent,
  status: document.querySelector('#status').textContent
})`)
await mkdir('artifacts', { recursive: true })
const shot = await chat.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
await writeFile('artifacts/full-chat-tool-smoke.png', Buffer.from(shot.data, 'base64'))
await writeFile('artifacts/full-chat-tool-smoke.json', JSON.stringify(report, null, 2))
console.log(JSON.stringify(report))
chat.close()

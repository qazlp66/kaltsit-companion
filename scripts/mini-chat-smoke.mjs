import fs from 'node:fs/promises'
import { WebSocket } from 'ws'

const port = Number(process.env.KALTSIT_CDP_PORT || 9333)
const outputImage = new URL('../artifacts/mini-chat-smoke.png', import.meta.url)
const outputOrbImage = new URL('../artifacts/mini-chat-orb-smoke.png', import.meta.url)
const outputHudHiddenImage = new URL('../artifacts/pet-hud-hidden-smoke.png', import.meta.url)
const outputReport = new URL('../artifacts/mini-chat-smoke.json', import.meta.url)
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function targets() {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`)
  if (!response.ok) throw new Error(`CDP target list failed: ${response.status}`)
  return response.json()
}

async function waitForTarget(match, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const target = (await targets()).find(match)
    if (target) return target
    await wait(200)
  }
  throw new Error('Timed out waiting for Electron renderer target')
}

function connect(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  ws.on('message', raw => {
    const message = JSON.parse(String(raw))
    if (!message.id || !pending.has(message.id)) return
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) reject(new Error(message.error.message))
    else resolve(message.result)
  })
  const ready = new Promise((resolve, reject) => {
    ws.once('open', resolve)
    ws.once('error', reject)
  })
  return {
    async call(method, params = {}) {
      await ready
      const requestId = ++id
      const response = new Promise((resolve, reject) => pending.set(requestId, { resolve, reject }))
      ws.send(JSON.stringify({ id: requestId, method, params }))
      return response
    },
    close() { ws.close() },
  }
}

async function evaluate(client, expression) {
  const result = await client.call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result?.value
}

const petTarget = await waitForTarget(target => target.type === 'page' && target.title === 'Kaltsit Companion')
const pet = connect(petTarget)
const miniTarget = await waitForTarget(target => target.type === 'page' && target.title === '凯尔希速聊')
const mini = connect(miniTarget)
await wait(500)

const orbInitial = await evaluate(mini, `({
  x: screenX, y: screenY, width: outerWidth, height: outerHeight,
  orbMode: document.body.classList.contains('orb-mode'),
  orbVisible: getComputedStyle(document.querySelector('#orb-shell')).display === 'grid',
  panelHidden: getComputedStyle(document.querySelector('#mini-shell')).display === 'none',
  imageReady: document.querySelector('#mini-orb img').complete && document.querySelector('#mini-orb img').naturalWidth > 0
})`)
const orbShot = await mini.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
await fs.mkdir(new URL('../artifacts/', import.meta.url), { recursive: true })
await fs.writeFile(outputOrbImage, Buffer.from(orbShot.data, 'base64'))

await mini.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 38, y: 38, button: 'left', buttons: 1, clickCount: 1 })
await mini.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 58, y: 53, button: 'left', buttons: 1 })
await wait(120)
await mini.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 58, y: 53, button: 'left', buttons: 0, clickCount: 1 })
await wait(300)
const orbDragged = await evaluate(mini, `({
  x: screenX, y: screenY, width: outerWidth, height: outerHeight,
  orbMode: document.body.classList.contains('orb-mode')
})`)

await mini.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 38, y: 38, button: 'left', buttons: 1, clickCount: 1 })
await mini.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 38, y: 38, button: 'left', buttons: 0, clickCount: 1 })
await wait(350)

const initial = await evaluate(mini, `({
  x: screenX, y: screenY, width: outerWidth, height: outerHeight,
  inputFocused: document.activeElement?.id === 'mini-input',
  mode: document.querySelector('#mini-mode').dataset.mode,
  hasSharedStatus: document.querySelector('#mini-status').textContent.includes('连接')
})`)
const stripAvatarPoint = await evaluate(mini, `(() => {
  const rect = document.querySelector('#strip-avatar').getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
})()`)
await mini.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: stripAvatarPoint.x, y: stripAvatarPoint.y, button: 'left', buttons: 1, clickCount: 1 })
await mini.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: stripAvatarPoint.x, y: stripAvatarPoint.y, button: 'left', buttons: 0, clickCount: 1 })
await wait(350)
const avatarCollapsed = await evaluate(mini, `({ width: outerWidth, height: outerHeight, orbMode: document.body.classList.contains('orb-mode') })`)
await mini.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 38, y: 38, button: 'left', buttons: 1, clickCount: 1 })
await mini.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 38, y: 38, button: 'left', buttons: 0, clickCount: 1 })
await wait(350)
const avatarReexpanded = await evaluate(mini, `({ width: outerWidth, height: outerHeight, orbMode: document.body.classList.contains('orb-mode'), inputFocused: document.activeElement?.id === 'mini-input' })`)
const petBounds = await evaluate(pet, '({ x: screenX, y: screenY, width: outerWidth, height: outerHeight })')

const modeDisabled = await evaluate(mini, `document.querySelector('#mini-mode').disabled`)
let modeSwitchVerified = modeDisabled
if (!modeDisabled) {
  await evaluate(mini, `document.querySelector('#mini-mode').click()`)
  await wait(300)
  const rpMode = await evaluate(mini, `document.querySelector('#mini-mode').dataset.mode`)
  await evaluate(mini, `document.querySelector('#mini-mode').click()`)
  await wait(300)
  const taskMode = await evaluate(mini, `document.querySelector('#mini-mode').dataset.mode`)
  modeSwitchVerified = rpMode === 'rp' && taskMode === 'task'
}

await evaluate(mini, `document.querySelector('#mini-collapse').click()`)
await wait(350)
const collapsedSize = await evaluate(mini, '({ x: screenX, y: screenY, width: outerWidth, height: outerHeight })')
await evaluate(mini, `document.querySelector('#mini-orb').click()`)
await wait(350)
const expandedBounds = await evaluate(mini, '({ x: screenX, y: screenY, width: outerWidth, height: outerHeight })')

await evaluate(mini, `(() => {
  const input = document.querySelector('#mini-input')
  input.value = '只回复：便携对话正常'
  document.querySelector('#mini-composer').requestSubmit()
  return true
})()`)
const deadline = Date.now() + 120000
let responseText = ''
while (Date.now() < deadline) {
  responseText = await evaluate(mini, `document.querySelector('#mini-messages .message.assistant:last-child')?.textContent || ''`)
  const pending = await evaluate(mini, `Boolean(document.querySelector('#mini-messages .message.pending'))`)
  if (!pending && responseText && responseText !== '博士，直接说。我在听。') break
  await wait(500)
}

const shot = await mini.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
await fs.mkdir(new URL('../artifacts/', import.meta.url), { recursive: true })
await fs.writeFile(outputImage, Buffer.from(shot.data, 'base64'))

await evaluate(mini, 'window.companion.openFullChat()')
const fullTarget = await waitForTarget(target => target.type === 'page' && (target.title === '凯尔希 · 对话' || target.title === '凯尔希 · Agent 工作台'))
const full = connect(fullTarget)
await wait(400)
const fullChat = await evaluate(full, `({
  inputPresent: Boolean(document.querySelector('#input')),
  composerPresent: Boolean(document.querySelector('#composer')),
  title: document.title
})`)
const miniHiddenForFull = await evaluate(mini, 'document.hidden')
await evaluate(full, 'window.companion.closeChat()')
await evaluate(pet, 'window.companion.toggleMiniChat()')
await wait(250)

const hudWasHidden = await evaluate(pet, `document.querySelector('#pet-shell').classList.contains('hud-hidden')`)
if (hudWasHidden) {
  await evaluate(pet, `document.querySelector('#hud-toggle').click()`)
  await wait(250)
}
const petDragZone = await evaluate(pet, `(() => {
  const zone = document.querySelector('#pet-drag-zone')
  const rect = zone.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  return { x, y, width: rect.width, height: rect.height, hit: document.elementFromPoint(x, y)?.id, appRegion: getComputedStyle(zone).getPropertyValue('-webkit-app-region') || getComputedStyle(zone).webkitAppRegion }
})()`)
const hudTogglePoint = await evaluate(pet, `(() => {
  const rect = document.querySelector('#hud-toggle').getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
})()`)
await pet.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: hudTogglePoint.x, y: hudTogglePoint.y, button: 'left', buttons: 1, clickCount: 1 })
await pet.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hudTogglePoint.x, y: hudTogglePoint.y, button: 'left', buttons: 0, clickCount: 1 })
await wait(350)
const hudHidden = await evaluate(pet, `({
  hiddenClass: document.querySelector('#pet-shell').classList.contains('hud-hidden'),
  pressed: document.querySelector('#hud-toggle').getAttribute('aria-pressed') === 'true',
  statusHidden: getComputedStyle(document.querySelector('.status-card')).visibility === 'hidden',
  actionsHidden: getComputedStyle(document.querySelector('.actions')).visibility === 'hidden',
  bubbleHidden: getComputedStyle(document.querySelector('#bubble')).visibility === 'hidden',
  stageTop: getComputedStyle(document.querySelector('#pet-stage')).top
})`)
const hudShot = await pet.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
await fs.writeFile(outputHudHiddenImage, Buffer.from(hudShot.data, 'base64'))

const miniIsLeft = orbInitial.x + orbInitial.width + 10 === petBounds.x
const miniIsRight = petBounds.x + petBounds.width + 10 === orbInitial.x
const report = {
  orbInitial,
  orbDefaultVerified: orbInitial.width === 76 && orbInitial.height === 76 && orbInitial.orbMode && orbInitial.orbVisible && orbInitial.panelHidden && orbInitial.imageReady,
  dragGesture: { from: { x: 38, y: 38 }, to: { x: 58, y: 53 } },
  orbDragged,
  dragVerified: orbDragged.orbMode && orbDragged.width === 76 && orbDragged.height === 76 && (orbDragged.x !== orbInitial.x || orbDragged.y !== orbInitial.y),
  initial,
  physicalOrbClickVerified: orbDragged.orbMode && initial.width === 620 && initial.height === 96,
  stripVerified: initial.width === 620 && initial.height === 96 && initial.inputFocused,
  avatarCollapsed,
  avatarReexpanded,
  avatarToggleVerified: avatarCollapsed.width === 76 && avatarCollapsed.height === 76 && avatarCollapsed.orbMode && avatarReexpanded.width === 620 && avatarReexpanded.height === 96 && !avatarReexpanded.orbMode && avatarReexpanded.inputFocused,
  petBounds,
  attachedToPet: miniIsLeft || miniIsRight,
  modeSwitchVerified,
  collapsedSize,
  expandedBounds,
  positionPreserved: collapsedSize.x === initial.x && collapsedSize.y === initial.y && expandedBounds.x === initial.x && expandedBounds.y === initial.y,
  collapseVerified: collapsedSize.width === 76 && collapsedSize.height === 76 && expandedBounds.width === 620 && expandedBounds.height === 96,
  responseText,
  responseVerified: responseText.includes('便携对话正常'),
  fullChat,
  fullChatVerified: fullChat.inputPresent && fullChat.composerPresent && miniHiddenForFull,
  petDragZone,
  petCenterDragZoneVerified: petDragZone.hit === 'pet-drag-zone' && petDragZone.appRegion === 'drag',
  hudHidden,
  hudHiddenVerified: hudHidden.hiddenClass && hudHidden.pressed && hudHidden.statusHidden && hudHidden.actionsHidden && hudHidden.bubbleHidden && hudHidden.stageTop === '0px',
  hudHiddenScreenshot: outputHudHiddenImage.pathname.replace(/^\//, ''),
  orbScreenshot: outputOrbImage.pathname.replace(/^\//, ''),
  screenshot: outputImage.pathname.replace(/^\//, ''),
}
await fs.writeFile(outputReport, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report))
full.close()
mini.close()
pet.close()

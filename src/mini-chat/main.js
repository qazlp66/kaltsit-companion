const messages = document.querySelector('#mini-messages')
const form = document.querySelector('#mini-composer')
const input = document.querySelector('#mini-input')
const send = document.querySelector('#mini-send')
const modeButton = document.querySelector('#mini-mode')
const status = document.querySelector('#mini-status')
const collapseButton = document.querySelector('#mini-collapse')
const orb = document.querySelector('#mini-orb')
const orbShell = document.querySelector('#orb-shell')
const stripAvatar = document.querySelector('#strip-avatar')
const dragHandle = document.querySelector('#mini-drag')
const DRAG_THRESHOLD = 5
let suppressOrbClick = false
let pending = false
let collapsed = true
let rpAvailable = false
let chatMode = 'task'

function appendMessage(role, text, extraClass = '') {
  const item = document.createElement('article')
  item.className = `message ${role}${extraClass ? ` ${extraClass}` : ''}`
  item.textContent = String(text || '')
  messages.append(item)
  while (messages.children.length > 10) messages.firstElementChild.remove()
  messages.scrollTop = messages.scrollHeight
  return item
}

function renderMode() {
  modeButton.dataset.mode = chatMode
  modeButton.textContent = chatMode === 'rp' ? 'RP' : '任务'
  modeButton.title = rpAvailable ? '切换任务 / RP 模式' : 'RP 服务未配置'
  modeButton.disabled = !rpAvailable || pending
}

function resizeInput() {
  input.style.height = 'auto'
  input.style.height = `${Math.min(input.scrollHeight, 66)}px`
}

function installDragSurface(surface, suppressOrb = false) {
  let gesture = null

  surface.addEventListener('pointerdown', event => {
    if (event.button !== 0) return
    gesture = {
      pointerId: event.pointerId,
      startX: event.screenX,
      startY: event.screenY,
      windowX: window.screenX,
      windowY: window.screenY,
      dragging: false,
    }
    surface.setPointerCapture(event.pointerId)
  })

  surface.addEventListener('pointermove', event => {
    if (!gesture || event.pointerId !== gesture.pointerId) return
    const dx = event.screenX - gesture.startX
    const dy = event.screenY - gesture.startY
    if (!gesture.dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    gesture.dragging = true
    surface.classList.add('dragging')
    if (suppressOrb) suppressOrbClick = true
    void window.companion.moveMiniChat({ x: gesture.windowX + dx, y: gesture.windowY + dy })
  })

  const finish = event => {
    if (!gesture || event.pointerId !== gesture.pointerId) return
    const dragged = gesture.dragging
    gesture = null
    surface.classList.remove('dragging')
    if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId)
    if (dragged && suppressOrb) setTimeout(() => { suppressOrbClick = false }, 0)
  }
  surface.addEventListener('pointerup', finish)
  surface.addEventListener('pointercancel', finish)
}

function renderCollapsed(next) {
  collapsed = Boolean(next)
  document.body.classList.toggle('orb-mode', collapsed)
  collapseButton.title = '收起为悬浮球'
  collapseButton.setAttribute('aria-label', '收起为悬浮球')
  if (!collapsed) requestAnimationFrame(() => input.focus())
}

async function submitMessage() {
  const text = input.value.trim()
  if (!text || pending) return
  pending = true
  appendMessage('user', text)
  input.value = ''
  resizeInput()
  const waiting = appendMessage('assistant', '正在处理…', 'pending')
  send.disabled = true
  renderMode()
  status.textContent = chatMode === 'rp' ? 'RP 链路处理中' : 'Hermes 任务处理中'
  try {
    const reply = await window.companion.sendChat(text)
    waiting.classList.remove('pending')
    waiting.textContent = String(reply || '已完成。')
    status.textContent = chatMode === 'rp' ? 'RP 模式 · 共享核心已连接' : '任务模式 · 共享核心已连接'
  } catch (error) {
    waiting.classList.remove('pending')
    waiting.classList.add('error')
    waiting.textContent = `发送失败：${error.message || error}`
    status.textContent = '链路异常，请稍后重试'
  } finally {
    pending = false
    send.disabled = false
    renderMode()
    input.focus()
  }
}

form.addEventListener('submit', event => {
  event.preventDefault()
  void submitMessage()
})

input.addEventListener('input', resizeInput)
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    void submitMessage()
  }
})

modeButton.addEventListener('click', async () => {
  if (!rpAvailable || pending) return
  const next = chatMode === 'task' ? 'rp' : 'task'
  const result = await window.companion.setChatMode(next)
  chatMode = result.mode
  renderMode()
  status.textContent = chatMode === 'rp' ? 'RP 模式 · 私有记忆隔离' : '任务模式 · Hermes 工具可用'
  input.focus()
})

async function collapseToOrb() {
  await window.companion.setMiniChatCollapsed(true)
  renderCollapsed(true)
}

collapseButton.addEventListener('click', collapseToOrb)
stripAvatar.addEventListener('click', collapseToOrb)

orbShell.addEventListener('click', async event => {
  if (suppressOrbClick) {
    event.preventDefault()
    suppressOrbClick = false
    return
  }
  await window.companion.setMiniChatCollapsed(false)
  renderCollapsed(false)
})

installDragSurface(orbShell, true)
installDragSurface(dragHandle)

window.companion.onMiniChatCollapsed(renderCollapsed)

document.querySelector('#mini-close').addEventListener('click', () => window.companion.closeMiniChat())
document.querySelector('#mini-full').addEventListener('click', () => window.companion.openFullChat())
document.querySelector('#mini-transfer').addEventListener('click', async () => {
  const text = input.value.trim()
  await window.companion.openFullChat({ text, mode: chatMode })
  input.value = ''
  resizeInput()
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') window.companion.closeMiniChat()
})

async function boot() {
  const rp = await window.companion.getRpStatus().catch(() => ({ configured: false, mode: 'task' }))
  rpAvailable = Boolean(rp.configured)
  chatMode = rp.mode === 'rp' ? 'rp' : 'task'
  renderMode()
  resizeInput()
  renderCollapsed(collapsed)
}

boot()

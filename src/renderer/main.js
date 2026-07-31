import { SpriteRenderer } from './sprite-renderer.js'
import { Live2DRenderer } from './live2d-renderer.js'
import { SpineRenderer, loadSpineRuntime } from './spine-renderer.js'
import { normalizePetScale } from '../core/pet-scale.js'

const pet = document.querySelector('#pet')
const shell = document.querySelector('#pet-shell')
const connection = document.querySelector('#connection')
const mode = document.querySelector('#mode')
const hudToggle = document.querySelector('#hud-toggle')
const scaleValue = document.querySelector('#pet-scale-value')
const backgroundVoiceStatus = document.querySelector('#background-voice-status')
let petScale = normalizePetScale(localStorage.getItem('kaltsit-pet-scale') || 1)
let renderer = null
let spriteUrls = null

function loadExternalScript(url) {
  if ([...document.scripts].some(script => script.src === url)) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = url
    script.onload = resolve
    script.onerror = () => reject(new Error('Cubism Core 加载失败'))
    document.head.append(script)
  })
}

async function activateSprite() {
  await renderer?.destroy?.()
  pet.replaceChildren()
  pet.style.backgroundImage = ''
  spriteUrls ||= Object.fromEntries(await Promise.all(
    ['mascot.webp', 'mascot-actions.webp', 'mascot-actions-cute.webp', 'mascot-actions-move.webp']
      .map(async name => [name, await window.companion.getAssetUrl(name)])))
  renderer = new SpriteRenderer(pet, spriteUrls)
  renderer.setAction('idle')
}

function renderState(state) {
  const trust = Math.max(0, Math.min(1000, Number(state.trust) || 0))
  document.querySelector('#trust').textContent = `${trust} / 1000`
  document.querySelector('#progress-fill').style.width = `${trust / 10}%`
  document.querySelector('#mood').textContent = state.mood ?? 70
  document.querySelector('#energy').textContent = state.energy ?? 80
  const stages = [[1000,'羁绊'],[950,'默契'],[800,'亲近'],[700,'信赖'],[550,'放松'],[300,'熟悉'],[100,'观察'],[0,'冷静']]
  document.querySelector('#stage').textContent = stages.find(([at]) => trust >= at)[1]
}

function showBubble(text) {
  document.querySelector('#bubble').textContent = text
  shell.classList.add('show-bubble')
  clearTimeout(showBubble.timer)
  showBubble.timer = setTimeout(() => shell.classList.remove('show-bubble'), 4200)
}

function renderConnection({ api = false, bridge = false } = {}) {
  const online = Boolean(api || bridge)
  connection.textContent = bridge ? 'Hermes 已连接' : online ? 'Hermes 在线' : 'Hermes 离线'
  connection.className = online ? 'online' : 'offline'
  mode.textContent = bridge ? 'Hermes 联动模式' : online ? 'Hermes 对话模式' : '独立陪伴模式'
}

function renderHudVisibility(hidden) {
  const next = Boolean(hidden)
  shell.classList.toggle('hud-hidden', next)
  hudToggle.setAttribute('aria-pressed', String(next))
  hudToggle.setAttribute('aria-label', next ? '显示桌宠界面' : '隐藏桌宠界面')
  hudToggle.title = next ? '显示桌宠界面' : '隐藏桌宠界面'
}

async function applyPetScale(value) {
  petScale = normalizePetScale(value)
  const scaleBand = petScale <= 0.4 ? 'tiny' : petScale <= 0.7 ? 'compact' : 'standard'
  shell.style.setProperty('--pet-scale', String(petScale))
  shell.dataset.scaleBand = scaleBand
  scaleValue.textContent = `${Math.round(petScale * 100)}%`
  document.querySelector('#pet-scale-down').disabled = petScale <= 0.3
  document.querySelector('#pet-scale-up').disabled = petScale >= 1.6
  localStorage.setItem('kaltsit-pet-scale', String(petScale))
  return window.companion.setPetScale(petScale)
}

function renderMotion(state = 'idle') {
  const idleMotions = ['idle-dozing', 'idle-reading', 'idle-stretching', 'idle-head-tilt', 'idle-hair-touch', 'idle-humming', 'idle-daydreaming', 'idle-organize']
  const next = ['idle', ...idleMotions, 'listening', 'thinking', 'tool', 'speaking', 'proactive', 'touch', 'feed', 'error'].includes(state) ? state : 'idle'
  shell.dataset.motion = next
  const action = { idle: 'idle', 'idle-dozing': 'cuddle', 'idle-reading': 'work', 'idle-stretching': 'wave', 'idle-head-tilt': 'paw', 'idle-hair-touch': 'paw', 'idle-humming': 'heart', 'idle-daydreaming': 'idle', 'idle-organize': 'work', listening: 'paw', thinking: 'work', tool: 'work', speaking: 'wave', proactive: 'heart', touch: 'cuddle', feed: 'drink', error: 'stern' }[next]
  if (next === 'idle') renderer?.setAction?.('idle')
  else renderer?.play?.(action, idleMotions.includes(next) ? 6000 : next === 'proactive' ? 2600 : 2200)
}

function renderBackgroundVoice(state = {}) {
  const enabled = Boolean(state.enabled)
  backgroundVoiceStatus.hidden = false
  backgroundVoiceStatus.setAttribute('aria-pressed', String(enabled))
  backgroundVoiceStatus.textContent = enabled ? `MIC ${String(state.phase || 'ON').toUpperCase()}` : 'MIC OFF'
  backgroundVoiceStatus.title = enabled ? '后台语音运行中，点击打开完整聊天' : '后台语音未开启，点击打开完整聊天'
  shell.classList.toggle('background-voice-active', enabled)
}

async function boot() {
  renderHudVisibility(localStorage.getItem('kaltsit-hud-hidden') === '1')
  await activateSprite()
  await applyPetScale(petScale)
  const smokeAction = await window.companion.getSmokeAction()
  if (smokeAction) renderer.setAction(smokeAction)
  renderState(await window.companion.getState())
  const agentStatus = await window.companion.getAgentStatus().catch(() => ({ api: false }))
  renderConnection({ api: agentStatus.api, bridge: false })
  window.companion.onStateChanged(renderState)
  window.companion.onProactive(action => {
    showBubble(action.message)
    renderer?.play('wave', 2200)
  })
  window.companion.onHermesEvent(async event => {
    if (event.type === 'hermes.disconnected') {
      const status = await window.companion.getAgentStatus().catch(() => ({ api: false }))
      renderConnection({ api: status.api, bridge: false })
    } else {
      renderConnection({ api: true, bridge: true })
    }
    const lines = {
      'hermes.connected': '连接已经建立。接下来的任务状态由我接管。',
      'tool.started': '工具协议正在执行。不要重复操作。',
      'response.completed': '任务完成。结果已经整理好了。',
      'response.error': '出现异常。先检查原因，不要盲目重试。',
      'hermes.disconnected': '任务联动已断开。Hermes 对话仍会独立检测。'
    }
    if (lines[event.type]) showBubble(lines[event.type])
    if (event.type === 'tool.started') renderer.play('work', 2400)
    if (event.type === 'response.completed') renderer.play('wave', 2200)
    if (event.type === 'response.error') renderer.play('stern', 2600)
    if (event.type === 'hermes.disconnected') renderer.play('cuddle', 2300)
  })
  window.companion.onLipSyncStart?.(() => {
    if (renderer?.lipSync) { renderer.lipSync.start() }
  })
  window.companion.onLipSyncStop?.(() => {
    if (renderer?.lipSync) { renderer.lipSync.stop() }
  })
  window.companion.onLipSyncPulse?.(() => {
    if (renderer?.lipSync) { renderer.lipSync.pulse() }
  })
  window.companion.onExpressionSet?.((emotion) => {
    renderer?.setEmotion?.(emotion)
  })
  window.companion.onPetMotion?.(renderMotion)
  window.companion.onBackgroundVoiceState?.(renderBackgroundVoice)
  window.companion.onActivity?.((activity) => {
    const bubble = document.querySelector('#bubble')
    if (bubble && activity.tier !== 'idle') {
      bubble.textContent = `博士正在${activity.statusText}`
      shell.classList.add('show-bubble')
      clearTimeout(showBubble.timer)
      showBubble.timer = setTimeout(() => shell.classList.remove('show-bubble'), 5000)
    }
  })
  setInterval(() => {
    if (!shell.dataset.motion || shell.dataset.motion === 'idle') {
      const actions = ['paw', 'wave', 'cuddle', 'idle']
      renderer?.play?.(actions[Math.floor(Math.random() * actions.length)], 1800)
    }
  }, 32000)
}

document.querySelector('#touch').addEventListener('click', async () => {
  const feedback = await window.companion.applyTouch({ zone: 'head', scope: 'daily' })
  const result = feedback.bond
  if (result?.state) renderState(result.state)
  renderer?.play(result?.state?.trust >= 800 ? 'heart' : 'paw', 1800)
  showBubble(feedback?.dialogue || (result?.capped ? '今天的互动记录已经足够。' : `亲密度 +${result?.gained || 0}。不要得意忘形，博士。`))
})
document.querySelector('#feed').addEventListener('click', async () => {
  const result = await window.companion.applyBondAction('feed')
  renderState(result.state)
  renderer?.play('drink', 2300)
  showBubble(result.capped ? '今天的补给次数已经达到上限。' : `补给已接收。亲密度 +${result.gained}。`)
})
document.querySelector('#sprite').addEventListener('click', async () => {
  await activateSprite()
  showBubble('已切换回小人形态。')
})
document.querySelector('#quick-chat').addEventListener('click', () => window.companion.toggleMiniChat())
document.querySelector('#chat').addEventListener('click', () => window.companion.toggleChat())
document.querySelector('#pet-scale-down').addEventListener('click', () => applyPetScale(petScale - 0.1))
document.querySelector('#pet-scale-up').addEventListener('click', () => applyPetScale(petScale + 0.1))
document.querySelector('#pet-scale-reset').addEventListener('click', () => applyPetScale(1))
backgroundVoiceStatus.addEventListener('click', () => window.companion.toggleChat())
hudToggle.addEventListener('click', () => {
  const hidden = !shell.classList.contains('hud-hidden')
  renderHudVisibility(hidden)
  localStorage.setItem('kaltsit-hud-hidden', hidden ? '1' : '0')
})
document.querySelector('#model').addEventListener('click', async () => {
  try {
    let coreUrl = await window.companion.getLive2DCoreUrl()
    if (!coreUrl) {
      showBubble('首次使用需要选择官方 live2dcubismcore.min.js。')
      const configured = await window.companion.configureLive2DCore()
      if (!configured.ok) return
      coreUrl = configured.url
    }
    await loadExternalScript(coreUrl)
    const imported = await window.companion.importLive2DModel()
    if (!imported.ok) {
      if (!imported.canceled) showBubble(`模型校验失败：${(imported.errors || []).join('；')}`)
      return
    }
    const live2d = new Live2DRenderer(pet)
    pet.style.backgroundImage = 'none'
    await live2d.load(imported.modelUrl)
    await renderer?.destroy?.()
    renderer = live2d
    showBubble('Live2D 模型已加载。Hermes 动作映射已经启用。')
  } catch (error) {
    await activateSprite()
    showBubble(`Live2D 加载失败，已恢复图集：${error.message}`)
  }
})
document.querySelector('#spine').addEventListener('click', async () => {
  try {
    const spineBtn = document.querySelector('#spine')
    spineBtn.disabled = true
    spineBtn.querySelector('span').textContent = '加载中'
    await loadSpineRuntime()
    const spine = new SpineRenderer(pet)
    pet.style.backgroundImage = 'none'
    await spine.load({
      skel: new URL('../../assets/spine/kaltsit-esperanta/dyn_illust_char_1052_kalts2.skel', import.meta.url).href,
      atlas: new URL('../../assets/spine/kaltsit-esperanta/dyn_illust_char_1052_kalts2.atlas', import.meta.url).href,
      hideSlotPrefix: 'ST_',
      subjectScale: 1.55
    })
    await renderer?.destroy?.()
    renderer = spine
    showBubble('思衡托 Spine 模型已加载。动作映射已启用。')
    spineBtn.querySelector('span').textContent = '思衡托'
    spineBtn.disabled = false
  } catch (error) {
    document.querySelector('#spine').querySelector('span').textContent = '思衡托'
    document.querySelector('#spine').disabled = false
    await activateSprite()
    showBubble(`Spine 加载失败，已恢复图集：${error.message}`)
  }
})
document.querySelector('#hide').addEventListener('click', () => window.companion.windowAction('hide'))
pet.addEventListener('dblclick', () => window.companion.toggleChat())

boot().catch(error => showBubble(`初始化失败：${error.message}`))

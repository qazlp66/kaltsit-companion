import { createAudioTurnDetector } from '../core/audio-turn.js'
import { audioInputDevices, microphoneConstraints, selectPreferredMicrophone } from '../core/microphone.js'
import { initialVoiceSession, reduceVoiceSession } from '../core/voice-session.js'
import { shouldSpeakProactive } from '../core/proactive-preferences.js'
import { renderMarkdown } from './markdown.js'
import { initialToolCardState, reduceToolCardState, toolCardView } from './tool-card.js'
import { mountCompanionPanel } from './companion-panel.js'
import { mountSharedSpace } from './shared-space.js'
import { responsivePanelState } from '../core/responsive-workbench.js'

const workbenchShell = document.querySelector('#workbench-shell')
let workspacePreferences = null
let companionPanel = null
let sharedSpace = null
let compactPanelOpen = null

function activateWorkspaceView(name) {
  document.querySelectorAll('[data-workspace-view]').forEach(button => button.classList.toggle('active', button.dataset.workspaceView === name))
  document.querySelectorAll('[data-workspace-view-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.workspaceViewPanel === name))
  if (name === 'companion') void companionPanel?.refresh().catch(error => showWorkspaceError(error))
  if (name === 'shared-space') void sharedSpace?.refresh().catch(error => showWorkspaceError(error))
}

function showWorkspaceError(error) {
  const active = document.querySelector('[data-workspace-view-panel].active .panel-error')
  if (!active) return
  active.hidden = false
  active.textContent = String(error?.message || error).replace(/^Error:\s*/, '')
}

function installCompanionViews() {
  companionPanel = mountCompanionPanel(document.querySelector('#companion-view'), window.companion)
  sharedSpace = mountSharedSpace(document.querySelector('#shared-space-view'), {
    ...window.companion,
    onTogether: action => {
      activateWorkspaceView('conversation')
      input.value = { work: '陪我一起完成接下来的工作。', rest: '陪我安静休息一会儿。', date: '我们来安排一次约会。' }[action] || ''
      input.focus()
    }
  })
  document.querySelectorAll('[data-workspace-view]').forEach(button => button.addEventListener('click', () => activateWorkspaceView(button.dataset.workspaceView)))
}

function activateExclusiveTabs(selector, panelAttribute, activeValue) {
  document.querySelectorAll(selector).forEach(button => button.classList.toggle('active', button.dataset[activeValue] === panelAttribute))
  document.querySelectorAll(`[data-${activeValue.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}-panel]`).forEach(panel => panel.classList.toggle('active', panel.dataset[`${activeValue}Panel`] === panelAttribute))
}

function applyWorkspacePreferences(preferences) {
  workspacePreferences = preferences
  if (!mediaRecorder) vad = createListeningVad(preferences)
  const layout = preferences.layout
  const panels = responsivePanelState({ width: window.innerWidth, leftCollapsed: layout.leftCollapsed, rightCollapsed: layout.rightCollapsed, compactOpen: compactPanelOpen })
  document.documentElement.style.setProperty('--left-width', `${layout.leftWidth}px`)
  document.documentElement.style.setProperty('--right-width', `${layout.rightWidth}px`)
  workbenchShell.classList.toggle('nav-collapsed', panels.leftCollapsed)
  workbenchShell.classList.toggle('inspector-collapsed', panels.rightCollapsed)
  document.querySelector('#toggle-workbench-nav').setAttribute('aria-pressed', String(panels.leftCollapsed))
  document.querySelector('#toggle-workbench-inspector').setAttribute('aria-pressed', String(panels.rightCollapsed))
  document.body.dataset.density = layout.density
  document.querySelector('#layout-density').value = layout.density
  document.querySelector('#task-route').value = preferences.routing.taskRoute
  document.querySelector('#voice-route').value = preferences.routing.voiceRoute
  document.querySelector('#accent-color').value = preferences.appearance.accent
  document.documentElement.style.setProperty('--acid', preferences.appearance.accent)
  document.querySelector('#glass-opacity').value = preferences.appearance.opacity
  document.querySelector('#glass-blur').value = preferences.appearance.blur
  document.querySelector('#font-scale').value = preferences.appearance.fontScale
  document.documentElement.style.setProperty('--workbench-opacity', preferences.appearance.opacity)
  document.documentElement.style.setProperty('--workbench-blur', `${preferences.appearance.blur}px`)
  document.documentElement.style.fontSize = `${preferences.appearance.fontScale * 100}%`
  document.querySelector('#voice-silence').value = preferences.voice.silenceMs
  document.querySelector('#voice-noise-gate').value = preferences.voice.noiseGate
  document.querySelector('#voice-speed').value = preferences.voice.speed
  document.querySelector('#progress-speech').value = preferences.voice.progressSpeech
  document.querySelector('#proactive-cooldown').value = preferences.proactive.cooldownMinutes
  document.querySelector('#proactive-daily-limit').value = preferences.proactive.dailyLimit
  document.querySelector('#rp-model').value = preferences.rp.model
  document.querySelector('#parameter-profile').value = preferences.rp.parameter_profile
  document.querySelectorAll('[data-reality-capability]').forEach(select => { select.value = preferences.companion.realityLinks[select.dataset.realityCapability] })
  document.querySelector('#reality-blocked-apps').value = preferences.companion.realityLinks.blockedApps.join('\n')
}

async function patchWorkspacePreferences(changes) {
  const next = await window.companion.setWorkspacePreferences(changes)
  applyWorkspacePreferences(next)
  return next
}

function installWorkbenchControls() {
  document.querySelectorAll('[data-workbench-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-workbench-tab]').forEach(item => item.classList.toggle('active', item === button))
    document.querySelectorAll('[data-workbench-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.workbenchPanel === button.dataset.workbenchTab))
  }))
  document.querySelectorAll('[data-inspector-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-inspector-tab]').forEach(item => item.classList.toggle('active', item === button))
    document.querySelectorAll('[data-inspector-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.inspectorPanel === button.dataset.inspectorTab))
  }))
  document.querySelector('#toggle-workbench-nav').addEventListener('click', () => {
    if (window.innerWidth <= 900) { compactPanelOpen = compactPanelOpen === 'left' ? null : 'left'; applyWorkspacePreferences(workspacePreferences) }
    else void patchWorkspacePreferences({ layout: { leftCollapsed: !workspacePreferences.layout.leftCollapsed } })
  })
  document.querySelector('#toggle-workbench-inspector').addEventListener('click', () => {
    if (window.innerWidth <= 900) { compactPanelOpen = compactPanelOpen === 'right' ? null : 'right'; applyWorkspacePreferences(workspacePreferences) }
    else void patchWorkspacePreferences({ layout: { rightCollapsed: !workspacePreferences.layout.rightCollapsed } })
  })
  window.addEventListener('resize', () => { if (window.innerWidth > 900) compactPanelOpen = null; if (workspacePreferences) applyWorkspacePreferences(workspacePreferences) })
  document.querySelector('#layout-density').addEventListener('change', event => patchWorkspacePreferences({ layout: { density: event.target.value } }))
  document.querySelector('#task-route').addEventListener('change', event => patchWorkspacePreferences({ routing: { taskRoute: event.target.value } }))
  document.querySelector('#voice-route').addEventListener('change', event => patchWorkspacePreferences({ routing: { voiceRoute: event.target.value } }))
  document.querySelector('#accent-color').addEventListener('change', event => patchWorkspacePreferences({ appearance: { accent: event.target.value } }))
  document.querySelector('#glass-opacity').addEventListener('change', event => patchWorkspacePreferences({ appearance: { opacity: event.target.value } }))
  document.querySelector('#glass-blur').addEventListener('change', event => patchWorkspacePreferences({ appearance: { blur: event.target.value } }))
  document.querySelector('#font-scale').addEventListener('change', event => patchWorkspacePreferences({ appearance: { fontScale: event.target.value } }))
  document.querySelector('#voice-silence').addEventListener('change', event => patchWorkspacePreferences({ voice: { silenceMs: event.target.value } }))
  document.querySelector('#voice-noise-gate').addEventListener('change', event => patchWorkspacePreferences({ voice: { noiseGate: event.target.value } }))
  document.querySelector('#voice-speed').addEventListener('change', event => patchWorkspacePreferences({ voice: { speed: event.target.value } }))
  document.querySelector('#progress-speech').addEventListener('change', event => patchWorkspacePreferences({ voice: { progressSpeech: event.target.value } }))
  document.querySelector('#proactive-cooldown').addEventListener('change', event => patchWorkspacePreferences({ proactive: { cooldownMinutes: event.target.value } }))
  document.querySelector('#proactive-daily-limit').addEventListener('change', event => patchWorkspacePreferences({ proactive: { dailyLimit: event.target.value } }))
  document.querySelector('#rp-model').addEventListener('change', event => patchWorkspacePreferences({ rp: { model: event.target.value } }))
  document.querySelector('#parameter-profile').addEventListener('change', event => patchWorkspacePreferences({ rp: { parameter_profile: event.target.value } }))
  document.querySelector('#worldbook-presets').addEventListener('change', event => patchWorkspacePreferences({ rp: { worldbook_presets: [...event.target.selectedOptions].map(option => option.value) } }))
  document.querySelectorAll('[data-reality-capability]').forEach(select => select.addEventListener('change', async event => {
    const realityLinks = await window.companion.setRealityLinks({ [event.target.dataset.realityCapability]: event.target.value })
    workspacePreferences.companion.realityLinks = realityLinks
  }))
  document.querySelector('#reality-blocked-apps').addEventListener('change', async event => {
    const blockedApps = event.target.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean)
    const realityLinks = await window.companion.setRealityLinks({ blockedApps })
    workspacePreferences.companion.realityLinks = realityLinks
  })
  document.querySelector('#reset-workbench').addEventListener('click', async () => applyWorkspacePreferences(await window.companion.resetWorkspacePreferences()))
  document.querySelector('#cancel-active-task').addEventListener('click', () => window.companion.cancelAgent())
  const bindResize = (id, side) => {
    const handle = document.querySelector(id)
    handle.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      const direction = event.key === 'ArrowRight' ? 1 : -1
      const current = side === 'left' ? workspacePreferences.layout.leftWidth : workspacePreferences.layout.rightWidth
      const delta = side === 'left' ? direction * 10 : -direction * 10
      patchWorkspacePreferences({ layout: { [side === 'left' ? 'leftWidth' : 'rightWidth']: current + delta } })
    })
  }
  bindResize('#left-resize', 'left')
  bindResize('#right-resize', 'right')
}

const messages = document.querySelector('#messages')
const input = document.querySelector('#input')
const send = document.querySelector('#send')
const callButton = document.querySelector('#call')
const callStrip = document.querySelector('#call-strip')
const callState = document.querySelector('#call-state')
const transcript = document.querySelector('#transcript')
const speakerButton = document.querySelector('#speaker')
const backgroundVoiceButton = document.querySelector('#background-voice')
const proactiveToggleButton = document.querySelector('#proactive-toggle')
const proactiveVoiceButton = document.querySelector('#proactive-voice')
const proactiveNowButton = document.querySelector('#proactive-now')
const microphoneSelect = document.querySelector('#microphone-select')
const stopGenerationButton = document.querySelector('#stop-generation')
const retryLastButton = document.querySelector('#retry-last')
const clearHistoryButton = document.querySelector('#clear-history')
const statusText = document.querySelector('#status')
const pulse = document.querySelector('.pulse')
const toolTimeline = document.querySelector('#tool-timeline')
const toolCards = new Map()

function renderToolCard(state) {
  let article = toolTimeline.querySelector(`[data-tool-call-id="${CSS.escape(state.id)}"]`)
  if (!article) {
    article = document.createElement('article')
    article.className = 'tool-card'
    article.dataset.toolCallId = state.id
    article.innerHTML = '<div class="tool-card-head"><strong></strong><span></span></div><pre></pre><div class="tool-card-foot"><small></small><button type="button">重试</button></div>'
    toolTimeline.append(article)
  }
  const view = toolCardView(state)
  article.className = `tool-card ${view.status}`
  article.querySelector('strong').textContent = view.tool
  article.querySelector('.tool-card-head span').textContent = view.statusLabel
  article.querySelector('pre').textContent = view.detail
  article.querySelector('small').textContent = view.elapsed
  const retry = article.querySelector('button')
  retry.hidden = !view.retryable
  retry.onclick = () => { if (view.retryable && lastUserText && !busy) void ask(lastUserText, { announceUser: false, forceAgent: true }).catch(() => {}) }
  toolTimeline.scrollTop = toolTimeline.scrollHeight
}

function handleAgentStreamEvent(event) {
  if (event.type === 'tool.started') {
    const state = initialToolCardState(event)
    toolCards.set(state.id, state)
    renderToolCard(state)
    document.querySelector('#tool-stream-state').textContent = '执行中'
    if (voice.active) transcript.textContent = `正在调用工具 · ${state.tool}`
    return
  }
  if (event.type.startsWith('tool.')) {
    const state = toolCards.get(event.toolCallId)
    if (!state) return
    const next = reduceToolCardState(state, event)
    toolCards.set(next.id, next)
    renderToolCard(next)
    if (['tool.completed', 'tool.failed'].includes(event.type)) document.querySelector('#tool-stream-state').textContent = event.type === 'tool.completed' ? '已完成' : '失败'
  }
}

function confirmToolRequest(preflight) {
  if (!preflight?.required) return true
  if (preflight.decision?.action === 'deny') {
    addMessage('system', `已阻止：${preflight.request.action}。目标不在允许范围或该类别已禁用。`)
    return false
  }
  if (preflight.decision?.action !== 'ask') return true
  const request = preflight.request
  return window.confirm(`工具执行确认\n\n动作：${request.action}\n目标：${request.target || '未指定'}\n风险：${request.risk}\n影响：${request.effect}\n\nHermes 工具层仍可能再次要求确认。`)
}

let voice = { ...initialVoiceSession }
let speakerEnabled = localStorage.getItem('kaltsit-tts-enabled') !== '0'
let backgroundVoiceEnabled = localStorage.getItem('background-voice-enabled') === '1'
let proactiveEnabled = true
let proactiveVoiceEnabled = false
let lastUserText = ''
let clearConfirmUntil = 0
let currentChatMode = 'task'
let busy = false
let voiceCapabilities = null
let mediaStream = null
let audioContext = null
let analyser = null
let mediaRecorder = null
let recorderChunks = []
let listeningArmedAt = 0
let listeningNoiseFloor = 0.004
let vadFrame = 0
let recordingStartedAt = 0
let submitRecording = false
let currentAudio = null
let currentStreamPlayer = null
let currentSpeechStreamId = null
let bargeRecorder = null
let bargeChunks = []
let bargeFrame = 0
let bargeMonitoring = false
let bargeTriggered = false
let bargeSubmit = false
let bargeStartedAt = 0
let bargeCandidateLastLoudAt = 0
let bargeNoiseFloor = 0
let voiceMode = 'local'
let realtimePeer = null
let realtimeChannel = null
let realtimeResponseText = ''
let realtimeAssistantItemId = null
let selectedMicrophoneId = localStorage.getItem('kaltsit-microphone-id') || ''
function createListeningVad(preferences = workspacePreferences) {
  return createAudioTurnDetector({
    threshold: preferences?.voice?.noiseGate ?? 0.018,
    minSpeechMs: 240,
    silenceMs: preferences?.voice?.silenceMs ?? 700,
    prerollMs: preferences?.voice?.prerollMs ?? 300
  })
}
let vad = createListeningVad()
const bargeVad = createAudioTurnDetector({ threshold: 0.012, minSpeechMs: 220, silenceMs: 450 })

function cleanError(error) {
  return String(error?.message || error || '未知错误')
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .replace(/^Error:\s*/, '')
}

function historyKey(mode = currentChatMode) { return mode === 'rp' ? 'chat-history-rp' : 'chat-history-task' }
function readHistory(mode = currentChatMode) {
  try { const value = JSON.parse(localStorage.getItem(historyKey(mode)) || '[]'); return Array.isArray(value) ? value.slice(-200) : [] } catch { return [] }
}
function writeHistory(entries, mode = currentChatMode) { localStorage.setItem(historyKey(mode), JSON.stringify(entries.slice(-200))) }
function renderHistory(mode = currentChatMode) {
  messages.replaceChildren()
  const history = readHistory(mode)
  lastUserText = [...history].reverse().find(entry => entry.role === 'user')?.text || ''
  if (!history.length) addMessage('assistant', '终端已连接。文字、语音和屏幕分析会使用同一段记忆。', '', { persist: false })
  else history.forEach(entry => addMessage(entry.role, entry.text, '', { persist: false }))
}

function addMessage(role, text, className = '', { persist = className !== 'pending' } = {}) {
  const article = document.createElement('article')
  article.className = `message ${role} ${className}`.trim()
  const span = document.createElement('span')
  if (role === 'assistant' && className !== 'pending') {
    span.className = 'markdown-body'
    span.innerHTML = renderMarkdown(text)
  } else span.textContent = text
  article.append(span)
  if (role === 'assistant' && className !== 'pending') {
    const actions = document.createElement('div')
    actions.className = 'message-actions'
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = '复制'; copy.addEventListener('click', () => navigator.clipboard.writeText(text))
    const replay = document.createElement('button'); replay.type = 'button'; replay.textContent = '重播'; replay.addEventListener('click', () => void speakStandalone(text))
    actions.append(copy, replay); article.append(actions)
  }
  messages.append(article)
  messages.scrollTop = messages.scrollHeight
  if (persist) {
    const history = readHistory()
    history.push({ role, text, timestamp: Date.now() })
    writeHistory(history)
  }
  return article
}

function updateVoice(event) {
  voice = reduceVoiceSession(voice, event)
  callStrip.className = `call-strip ${voice.active ? 'active' : ''} ${voice.phase}`
  const labels = { idle: '开始通话', listening: '正在聆听', thinking: '正在转写 / 思考', speaking: '正在回答', error: '语音异常' }
  callState.textContent = labels[voice.phase] || voice.phase
  transcript.textContent = voice.error || voice.transcript || (voice.phase === 'speaking' ? '点击麦克风可立即打断' : '本地 VAD · 连续轮次 · 可打断')
  callButton.title = voice.phase === 'speaking' ? '打断并继续说话' : (voice.active ? '结束通话' : '开始通话')
  const motion = { listening: 'listening', thinking: 'thinking', speaking: 'speaking', error: 'error', idle: 'idle' }[voice.phase] || 'idle'
  void window.companion.setPetMotion(motion).catch(() => false)
  void window.companion.setBackgroundVoiceState({ enabled: backgroundVoiceEnabled, phase: voice.phase }).catch(() => false)
}

function setBusy(value) {
  busy = value
  send.disabled = value
  stopGenerationButton.hidden = !value
}

async function ask(text, { announceUser = true, voiceTurn = false, forceAgent = false } = {}) {
  if (!text.trim()) return null
  lastUserText = text.trim()
  if (announceUser) addMessage('user', text)
  const pending = addMessage('assistant', '正在整理', 'pending')
  setBusy(true)
  await window.companion.setPetMotion('thinking').catch(() => false)
  try {
    let response
    const voiceRoute = voiceTurn && typeof window.companion.resolveVoiceRoute === 'function' ? await window.companion.resolveVoiceRoute(text) : null
    const useStream = currentChatMode === 'task' && (forceAgent || workspacePreferences?.routing?.taskRoute === 'hermes-agent' || voiceRoute === 'hermes')
    if (useStream && typeof window.companion.getToolPreflight === 'function') {
      const preflight = await window.companion.getToolPreflight(text)
      if (!confirmToolRequest(preflight)) {
        pending.remove()
        return null
      }
    }
    if (useStream && typeof window.companion.startAgentStream === 'function') {
      response = await new Promise((resolve, reject) => {
        let textResult = ''
        window.companion.startAgentStream(text, { voice: voiceTurn }, event => {
          handleAgentStreamEvent(event)
          if (event.type === 'text.delta') textResult += event.text
          if (event.type === 'response.completed') resolve((event.text || textResult).trim())
          if (event.type === 'response.error') reject(new Error(event.error || 'Agent 请求失败'))
        })
      })
    } else response = await window.companion.sendChat(text, { voice: voiceTurn })
    pending.remove()
    addMessage('assistant', response)
    await window.companion.setPetMotion('speaking').catch(() => false)
    return response
  } catch (error) {
    pending.remove()
    const message = cleanError(error)
    if (!/abort/i.test(message)) addMessage('system', `请求失败：${message}`)
    await window.companion.setPetMotion(/abort/i.test(message) ? 'idle' : 'error').catch(() => false)
    throw error
  } finally {
    setBusy(false)
    if (!voice.active) setTimeout(() => window.companion.setPetMotion('idle').catch(() => false), 1600)
  }
}

function createPcmStreamPlayer(context, { sampleRate = 24000 } = {}) {
  const sources = new Set()
  let nextStartTime = 0
  let providerDone = false
  let stopped = false
  let started = false
  let resolvePlayback
  let rejectPlayback
  const promise = new Promise((resolve, reject) => { resolvePlayback = resolve; rejectPlayback = reject })

  const maybeFinish = () => {
    if (!stopped && providerDone && sources.size === 0) resolvePlayback({ completed: true })
  }
  return {
    promise,
    async enqueue(bytes) {
      if (stopped) return
      if (context.state === 'suspended') await context.resume()
      const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
      const sampleCount = Math.floor(input.byteLength / 2)
      if (!sampleCount) return
      const view = new DataView(input.buffer, input.byteOffset, sampleCount * 2)
      const audioBuffer = context.createBuffer(1, sampleCount, sampleRate)
      const channel = audioBuffer.getChannelData(0)
      for (let index = 0; index < sampleCount; index += 1) channel[index] = view.getInt16(index * 2, true) / 32768
      const source = context.createBufferSource()
      source.buffer = audioBuffer
      source.connect(context.destination)
      sources.add(source)
      source.onended = () => {
        sources.delete(source)
        maybeFinish()
      }
      const startAt = Math.max(context.currentTime + 0.035, nextStartTime)
      nextStartTime = startAt + audioBuffer.duration
      source.start(startAt)
      if (!started) {
        started = true
        window.companion.startLipSync()
      }
    },
    finish() {
      providerDone = true
      maybeFinish()
    },
    fail(error) {
      if (stopped) return
      stopped = true
      for (const source of sources) { try { source.stop() } catch {} }
      sources.clear()
      rejectPlayback(error)
    },
    stop() {
      if (stopped) return
      stopped = true
      for (const source of sources) { try { source.stop() } catch {} }
      sources.clear()
      resolvePlayback({ aborted: true })
    }
  }
}

function stopPlayback({ preserveBargeIn = false } = {}) {
  if (!preserveBargeIn) stopBargeInCapture(false)
  if (currentSpeechStreamId) {
    void window.companion.cancelSpeechStream(currentSpeechStreamId).catch(() => false)
    currentSpeechStreamId = null
  }
  currentStreamPlayer?.stop()
  currentStreamPlayer = null
  if (currentAudio) {
    currentAudio.pause()
    currentAudio.src = ''
    currentAudio = null
  }
  window.companion.stopLipSync()
}

function stopBargeInCapture(submit = false) {
  bargeMonitoring = false
  bargeSubmit = submit
  cancelAnimationFrame(bargeFrame)
  bargeFrame = 0
  if (bargeRecorder?.state === 'recording') bargeRecorder.stop()
  else {
    bargeRecorder = null
    bargeChunks = []
  }
}

function startBargeRecorder() {
  if (!bargeMonitoring || bargeRecorder || !mediaStream?.active) return
  const mimeType = preferredAudioMime()
  const recorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream)
  const chunks = []
  bargeRecorder = recorder
  bargeChunks = chunks
  recorder.ondataavailable = event => {
    if (event.data?.size) chunks.push(event.data)
  }
  recorder.onstop = () => {
    const submit = bargeSubmit && bargeTriggered
    if (bargeRecorder === recorder) bargeRecorder = null
    if (bargeChunks === chunks) bargeChunks = []
    if (!submit) return
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })
    if (blob.size >= 1000) void processRecording(blob)
    else if (voice.active) void startListening()
  }
  recorder.onerror = () => stopBargeInCapture(false)
  recorder.start(100)
}

function monitorBargeIn() {
  cancelAnimationFrame(bargeFrame)
  if (!bargeMonitoring || !analyser || !voice.active) return
  const samples = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(samples)
  let energy = 0
  for (const sample of samples) energy += sample * sample
  const rms = Math.sqrt(energy / samples.length)
  if (!bargeNoiseFloor) bargeNoiseFloor = rms
  if (!bargeTriggered && rms < bargeNoiseFloor * 1.5) bargeNoiseFloor = bargeNoiseFloor * 0.97 + rms * 0.03
  const gate = Math.max(0.012, bargeNoiseFloor * 1.8)
  const now = performance.now()
  const gatedRms = now - bargeStartedAt < 350 || rms < gate ? 0 : rms
  const result = bargeVad.update(gatedRms, now)
  if (!bargeTriggered && result.loud) {
    bargeCandidateLastLoudAt = now
    startBargeRecorder()
  }
  if (!bargeTriggered && !result.hasSpeech && bargeRecorder?.state === 'recording' && !result.loud && now - bargeCandidateLastLoudAt >= 300) {
    bargeSubmit = false
    bargeRecorder.stop()
    bargeVad.reset()
    bargeCandidateLastLoudAt = 0
  }
  if (!bargeTriggered && result.hasSpeech) {
    bargeTriggered = true
    stopPlayback({ preserveBargeIn: true })
    void window.companion.cancelAgent()
    updateVoice({ type: 'barge-in' })
    transcript.textContent = '已打断，继续说完后自动发送'
  }
  if (bargeTriggered && result.shouldSubmit) {
    stopBargeInCapture(true)
    return
  }
  bargeFrame = requestAnimationFrame(monitorBargeIn)
}

function startBargeInCapture() {
  if (voiceMode !== 'local' || !voice.active || !mediaStream?.active || !analyser || bargeMonitoring) return
  bargeMonitoring = true
  bargeRecorder = null
  bargeChunks = []
  bargeTriggered = false
  bargeSubmit = false
  bargeStartedAt = performance.now()
  bargeCandidateLastLoudAt = 0
  bargeNoiseFloor = 0
  bargeVad.reset()
  monitorBargeIn()
}

async function playThinkingCue() {
  if (!speakerEnabled || !voice.active || voice.phase !== 'thinking') return
  try {
    const result = await window.companion.synthesizeSpeech('嗯。')
    if (!voice.active || voice.phase !== 'thinking') return
    const audio = new Audio(result.url)
    currentAudio = audio
    audio.onended = audio.onerror = () => {
      if (currentAudio === audio) currentAudio = null
      window.companion.stopLipSync()
    }
    await audio.play()
    window.companion.startLipSync()
  } catch {}
}

function resumeListening() {
  if (!voice.active) return
  updateVoice({ type: 'speech.ended' })
  if (voiceMode === 'local') void startListening()
}

async function playStreamingSpeech(text) {
  if (!audioContext || audioContext.state === 'closed') audioContext = new AudioContext()
  const player = createPcmStreamPlayer(audioContext, { sampleRate: 24000 })
  currentStreamPlayer = player
  const streamId = window.companion.startSpeechStream(text, event => {
    if (currentStreamPlayer !== player) return
    if (event.type === 'chunk') {
      void player.enqueue(event.audio)
      window.companion.pulseLipSync()
    } else if (event.type === 'done') player.finish()
    else if (event.type === 'aborted') player.stop()
    else if (event.type === 'error') player.fail(new Error(event.message || 'MiniMax 流式语音失败'))
  })
  currentSpeechStreamId = streamId
  try {
    return await player.promise
  } finally {
    if (currentStreamPlayer === player) currentStreamPlayer = null
    if (currentSpeechStreamId === streamId) currentSpeechStreamId = null
    window.companion.stopLipSync()
  }
}

async function speak(text) {
  stopPlayback({ preserveBargeIn: true })
  if (!speakerEnabled || !voice.active) {
    stopBargeInCapture(false)
    resumeListening()
    return
  }
  try {
    if (voiceCapabilities?.realtimeTts && typeof window.companion.startSpeechStream === 'function') {
      const result = await playStreamingSpeech(text)
      if (result?.aborted || !voice.active) return
      stopBargeInCapture(false)
      resumeListening()
      return
    }
    const result = await window.companion.synthesizeSpeech(text)
    if (!voice.active || voice.phase !== 'speaking') return
    const audio = new Audio(result.url)
    currentAudio = audio
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null
      window.companion.stopLipSync()
      stopBargeInCapture(false)
      if (!voice.active) return
      resumeListening()
    }
    audio.onerror = () => {
      if (currentAudio === audio) currentAudio = null
      window.companion.stopLipSync()
      stopBargeInCapture(false)
      if (!voice.active) return
      resumeListening()
    }
    await audio.play()
    window.companion.startLipSync()
    const lipPulse = setInterval(() => {
      if (!currentAudio || currentAudio.paused) {
        clearInterval(lipPulse)
        return
      }
      window.companion.pulseLipSync()
    }, 120)
  } catch (error) {
    stopBargeInCapture(false)
    addMessage('system', `语音播报失败：${cleanError(error)}`)
    if (!voice.active) return
    resumeListening()
  }
}

async function speakStandalone(text) {
  if (!speakerEnabled || !text) return
  stopPlayback()
  try {
    const result = await window.companion.synthesizeSpeech(text)
    const audio = new Audio(result.url)
    currentAudio = audio
    await window.companion.setPetMotion('speaking').catch(() => false)
    audio.onended = audio.onerror = () => {
      if (currentAudio === audio) currentAudio = null
      window.companion.stopLipSync()
      void window.companion.setPetMotion(backgroundVoiceEnabled ? 'listening' : 'idle').catch(() => false)
    }
    await audio.play()
    window.companion.startLipSync()
  } catch (error) { addMessage('system', `语音播报失败：${cleanError(error)}`) }
}

function realtimeSend(event) {
  if (realtimeChannel?.readyState !== 'open') return false
  realtimeChannel.send(JSON.stringify(event))
  return true
}

function responseTextFromEvent(event) {
  const parts = []
  for (const item of event?.response?.output || []) {
    for (const content of item?.content || []) {
      const text = content?.text || content?.transcript
      if (text) parts.push(String(text))
    }
  }
  return parts.join('').trim()
}

async function finalizeRealtimeResponse(event) {
  const text = (realtimeResponseText || responseTextFromEvent(event)).trim()
  realtimeResponseText = ''
  realtimeAssistantItemId = event?.response?.output?.[0]?.id || null
  if (!text || !voice.active || voiceMode !== 'realtime') return
  addMessage('assistant', text)
  updateVoice({ type: 'response.ready', text })
  await speak(text)
}

function handleRealtimeEvent(event) {
  const type = String(event?.type || '')
  if (type === 'session.created' || type === 'session.updated') {
    transcript.textContent = 'GPT Realtime Mini 已连接 · MiniMax 凯尔希音色'
    return
  }
  if (type === 'input_audio_buffer.speech_started') {
    if (voice.phase === 'thinking' || voice.phase === 'speaking') {
      stopPlayback()
      realtimeSend({ type: 'response.cancel' })
      if (realtimeAssistantItemId) realtimeSend({ type: 'conversation.item.delete', item_id: realtimeAssistantItemId })
      realtimeResponseText = ''
      realtimeAssistantItemId = null
      updateVoice({ type: 'barge-in' })
    }
    transcript.textContent = '正在聆听 · 可随时打断'
    return
  }
  if (type === 'conversation.item.input_audio_transcription.completed') {
    const text = String(event.transcript || '').trim()
    if (text) {
      addMessage('user', text)
      updateVoice({ type: 'transcript.final', text })
    }
    return
  }
  if (type === 'response.output_text.delta' || type === 'response.text.delta') {
    realtimeResponseText += String(event.delta || '')
    transcript.textContent = `正在组织回答 · ${realtimeResponseText.slice(-80)}`
    return
  }
  if (type === 'response.done') {
    void finalizeRealtimeResponse(event)
    return
  }
  if (type === 'error') {
    addMessage('system', `Realtime：${String(event?.error?.message || '会话异常')}`)
  }
}

function closeRealtime() {
  if (realtimeChannel) {
    realtimeChannel.onopen = null
    realtimeChannel.onmessage = null
    realtimeChannel.onclose = null
    realtimeChannel.close()
  }
  realtimePeer?.close()
  realtimeChannel = null
  realtimePeer = null
  realtimeResponseText = ''
  realtimeAssistantItemId = null
}

async function startRealtimeCall() {
  const session = await window.companion.createRealtimeSession()
  await ensureCapture()
  const peer = new RTCPeerConnection()
  realtimePeer = peer
  for (const track of mediaStream.getAudioTracks()) peer.addTrack(track, mediaStream)
  const channel = peer.createDataChannel('oai-events')
  realtimeChannel = channel
  channel.onmessage = message => {
    try { handleRealtimeEvent(JSON.parse(message.data)) } catch {}
  }
  channel.onopen = () => {
    transcript.textContent = 'GPT Realtime Mini 正在聆听 · MiniMax TTS'
  }
  channel.onclose = () => {
    if (voice.active && voiceMode === 'realtime') transcript.textContent = 'Realtime 连接已关闭'
  }
  const offer = await peer.createOffer()
  await peer.setLocalDescription(offer)
  const response = await fetch(session.callsUrl, {
    method: 'POST',
    body: offer.sdp,
    headers: {
      Authorization: `Bearer ${session.clientSecret}`,
      'Content-Type': 'application/sdp'
    }
  })
  if (!response.ok) throw new Error(`Realtime WebRTC 连接失败：HTTP ${response.status}`)
  await peer.setRemoteDescription({ type: 'answer', sdp: await response.text() })
}

async function handleTranscript(text) {
  const value = String(text || '').trim()
  if (!value || !voice.active) {
    if (voice.active) void startListening()
    return
  }
  updateVoice({ type: 'transcript.final', text: value })
  const turn = voice.turn
  startBargeInCapture()
  void playThinkingCue()
  try {
    const response = await ask(value, { voiceTurn: true })
    if (!voice.active || !response || voice.turn !== turn || voice.phase !== 'thinking') return
    updateVoice({ type: 'response.ready', text: response })
    await speak(response)
  } catch (error) {
    const message = cleanError(error)
    if (/abort/i.test(message) && (bargeTriggered || voice.phase === 'listening')) return
    stopBargeInCapture(false)
    if (voice.active) updateVoice({ type: 'error', message })
  }
}

function preferredAudioMime() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) || ''
}

async function refreshMicrophoneList() {
  if (!navigator.mediaDevices?.enumerateDevices) return null
  let devices = await navigator.mediaDevices.enumerateDevices()
  let inputs = audioInputDevices(devices)
  if (inputs.length && inputs.every(device => !device.label)) {
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true })
    probe.getTracks().forEach(track => track.stop())
    devices = await navigator.mediaDevices.enumerateDevices()
    inputs = audioInputDevices(devices)
  }
  const preferred = selectPreferredMicrophone(inputs, selectedMicrophoneId)
  selectedMicrophoneId = preferred?.deviceId || ''
  microphoneSelect.replaceChildren(...inputs.map((device, index) => {
    const option = document.createElement('option')
    option.value = device.deviceId
    option.textContent = device.label || `麦克风 ${index + 1}`
    option.selected = device.deviceId === selectedMicrophoneId
    return option
  }))
  microphoneSelect.disabled = inputs.length < 2
  microphoneSelect.title = preferred?.label || '未发现麦克风'
  if (selectedMicrophoneId) localStorage.setItem('kaltsit-microphone-id', selectedMicrophoneId)
  return preferred
}

async function ensureCapture() {
  if (mediaStream?.active && audioContext && analyser) return
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== 'function') {
    throw new Error('当前 Electron 环境不支持麦克风录音')
  }
  if (!selectedMicrophoneId) await refreshMicrophoneList()
  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: microphoneConstraints(selectedMicrophoneId)
  })
  audioContext = new AudioContext()
  await audioContext.resume()
  analyser = audioContext.createAnalyser()
  analyser.fftSize = 1024
  analyser.smoothingTimeConstant = 0.2
  audioContext.createMediaStreamSource(mediaStream).connect(analyser)
}

function monitorVoiceActivity() {
  cancelAnimationFrame(vadFrame)
  if (!mediaRecorder || mediaRecorder.state !== 'recording' || !analyser) return
  const samples = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(samples)
  let energy = 0
  for (const sample of samples) energy += sample * sample
  const rms = Math.sqrt(energy / samples.length)
  const now = performance.now()
  if (now - listeningArmedAt < 450) {
    listeningNoiseFloor = listeningNoiseFloor * 0.85 + rms * 0.15
  }
  const configuredNoiseGate = workspacePreferences?.voice?.noiseGate ?? 0.018
  const noiseGate = Math.max(configuredNoiseGate, listeningNoiseFloor * 2.4)
  const gatedRms = now - listeningArmedAt < 450 || rms < noiseGate ? 0 : rms
  const result = vad.update(gatedRms, now)
  if (!result.hasSpeech && gatedRms === 0 && rms < 0.05) {
    listeningNoiseFloor = listeningNoiseFloor * 0.97 + rms * 0.03
  }
  if (result.loud) transcript.textContent = `正在聆听 · 音量 ${Math.min(100, Math.round(rms * 700))}%`
  const elapsed = performance.now() - recordingStartedAt
  if (result.shouldSubmit || (result.hasSpeech && elapsed >= 20_000)) {
    stopRecording(true)
    return
  }
  if (!result.hasSpeech && elapsed >= 15_000) {
    stopRecording(false)
    return
  }
  vadFrame = requestAnimationFrame(monitorVoiceActivity)
}

function stopRecording(submit = false) {
  submitRecording = submit
  cancelAnimationFrame(vadFrame)
  vadFrame = 0
  if (mediaRecorder?.state === 'recording') mediaRecorder.stop()
}

async function processRecording(blob) {
  if (!voice.active) return
  if (blob.size < 1000) {
    void startListening()
    return
  }
  transcript.textContent = '本地语音转写中，首次加载模型可能需要片刻…'
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const result = await window.companion.transcribeAudio(bytes, blob.type || 'audio/webm')
    await handleTranscript(result.text)
  } catch (error) {
    const message = cleanError(error)
    if (/没有识别到有效语音/.test(message)) {
      transcript.textContent = '没有听清，继续聆听…'
      void startListening()
      return
    }
    updateVoice({ type: 'error', message })
    addMessage('system', `语音识别失败：${message}`)
  }
}

async function startListening() {
  if (!voice.active || voice.phase !== 'listening') return
  if (!voiceCapabilities?.asr) {
    updateVoice({ type: 'error', message: '本地语音识别后端不可用' })
    return
  }
  if (mediaRecorder) return
  try {
    await ensureCapture()
    vad = createListeningVad(workspacePreferences)
    vad.reset()
    submitRecording = false
    const mimeType = preferredAudioMime()
    mediaRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream)
    const recorder = mediaRecorder
    const chunks = []
    recorderChunks = chunks
    recorder.ondataavailable = event => {
      if (event.data?.size) chunks.push(event.data)
    }
    recorder.onstop = () => {
      const shouldSubmit = submitRecording
      if (recorderChunks === chunks) recorderChunks = []
      if (mediaRecorder === recorder) mediaRecorder = null
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })
      if (shouldSubmit) void processRecording(blob)
      else if (voice.active && voice.phase === 'listening') void startListening()
    }
    recorder.onerror = event => {
      updateVoice({ type: 'error', message: cleanError(event.error || '麦克风录音失败') })
    }
    recordingStartedAt = performance.now()
    listeningArmedAt = recordingStartedAt
    listeningNoiseFloor = 0.004
    recorder.start(250)
    transcript.textContent = '请说话，停顿后自动发送'
    monitorVoiceActivity()
  } catch (error) {
    updateVoice({ type: 'error', message: cleanError(error) })
    addMessage('system', `麦克风启动失败：${cleanError(error)}`)
  }
}

// Test-only surface used by Electron/CDP smoke; contains no credentials or raw audio.
window.__kaltsitVoiceDebug = {
  processRecording,
  capabilities: () => voiceCapabilities,
  state: () => ({ phase: voice.phase, mode: voiceMode })
}

async function releaseCapture() {
  stopRecording(false)
  mediaStream?.getTracks().forEach(track => track.stop())
  mediaStream = null
  analyser = null
  if (audioContext && audioContext.state !== 'closed') await audioContext.close().catch(() => {})
  audioContext = null
}

async function startCall() {
  updateVoice({ type: 'start' })
  if (voiceCapabilities?.realtime?.configured) {
    voiceMode = 'realtime'
    try {
      await startRealtimeCall()
      return
    } catch (error) {
      closeRealtime()
      voiceMode = 'local'
      addMessage('system', `Realtime 不可用，已切换本地语音：${cleanError(error)}`)
    }
  }
  voiceMode = 'local'
  void startListening()
}

function stopCall() {
  stopPlayback()
  closeRealtime()
  void window.companion.cancelAgent()
  updateVoice({ type: 'stop' })
  void releaseCapture()
}

callButton.addEventListener('click', () => {
  if (!voice.active) return void startCall()
  if (voice.phase === 'speaking' || voice.phase === 'thinking') {
    stopPlayback()
    void window.companion.cancelAgent()
    if (voiceMode === 'realtime') {
      realtimeSend({ type: 'response.cancel' })
      if (realtimeAssistantItemId) realtimeSend({ type: 'conversation.item.delete', item_id: realtimeAssistantItemId })
    }
    updateVoice({ type: 'barge-in' })
    if (voiceMode === 'local') void startListening()
    return
  }
  stopCall()
})

speakerButton.addEventListener('click', () => {
  speakerEnabled = !speakerEnabled
  localStorage.setItem('kaltsit-tts-enabled', speakerEnabled ? '1' : '0')
  speakerButton.classList.toggle('active', speakerEnabled)
  speakerButton.setAttribute('aria-pressed', String(speakerEnabled))
  if (!speakerEnabled) {
    stopPlayback()
    if (voice.active && voice.phase === 'speaking') resumeListening()
  }
})

microphoneSelect.addEventListener('change', async () => {
  selectedMicrophoneId = microphoneSelect.value
  localStorage.setItem('kaltsit-microphone-id', selectedMicrophoneId)
  microphoneSelect.title = microphoneSelect.selectedOptions[0]?.textContent || '麦克风'
  const wasActive = voice.active
  if (wasActive) stopCall()
  else await releaseCapture()
  transcript.textContent = `已切换：${microphoneSelect.selectedOptions[0]?.textContent || '麦克风'}`
  if (wasActive) await startCall()
})

backgroundVoiceButton.addEventListener('click', async () => {
  backgroundVoiceEnabled = !backgroundVoiceEnabled
  localStorage.setItem('background-voice-enabled', backgroundVoiceEnabled ? '1' : '0')
  backgroundVoiceButton.classList.toggle('active', backgroundVoiceEnabled)
  backgroundVoiceButton.setAttribute('aria-pressed', String(backgroundVoiceEnabled))
  if (backgroundVoiceEnabled && !voice.active) await startCall()
  if (!backgroundVoiceEnabled && voice.active) stopCall()
  updateVoice({ type: backgroundVoiceEnabled ? (voice.active ? 'speech.ended' : 'start') : 'stop' })
})

stopGenerationButton.addEventListener('click', async () => {
  await window.companion.cancelAgent().catch(() => false)
  setBusy(false)
  document.querySelectorAll('.message.pending').forEach(node => node.remove())
  await window.companion.setPetMotion(voice.active ? 'listening' : 'idle').catch(() => false)
})
retryLastButton.addEventListener('click', () => { if (!busy && lastUserText) void ask(lastUserText, { announceUser: false }).catch(() => {}) })
clearHistoryButton.addEventListener('click', () => {
  if (Date.now() > clearConfirmUntil) {
    clearConfirmUntil = Date.now() + 3000
    clearHistoryButton.querySelector('span').textContent = '再次点击确认'
    setTimeout(() => { if (Date.now() > clearConfirmUntil) clearHistoryButton.querySelector('span').textContent = '清空会话' }, 3100)
    return
  }
  writeHistory([])
  lastUserText = ''
  clearHistoryButton.querySelector('span').textContent = '清空会话'
  renderHistory()
})

document.querySelector('#composer').addEventListener('submit', async event => {
  event.preventDefault()
  const text = input.value.trim()
  if (!text || busy) return
  input.value = ''
  try {
    const response = await ask(text)
    if (voice.active && response) {
      updateVoice({ type: 'response.ready', text: response })
      await speak(response)
    }
  } catch {}
})

input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    document.querySelector('#composer').requestSubmit()
  }
})

document.querySelector('#vision').addEventListener('click', async () => {
  if (busy) return
  const question = input.value.trim() || '请深入分析当前屏幕：识别正在使用的应用、主要内容、异常状态和可执行的下一步。'
  input.value = ''
  addMessage('user', '看一下我当前的屏幕，并深入分析。')
  const pending = addMessage('assistant', '正在读取当前主屏幕', 'pending')
  setBusy(true)
  try {
    const response = await window.companion.analyzeScreen(question)
    pending.remove()
    addMessage('assistant', response)
    if (voice.active) {
      updateVoice({ type: 'response.ready', text: response })
      await speak(response)
    }
  } catch (error) {
    pending.remove()
    addMessage('system', `看屏失败：${cleanError(error)}`)
  } finally {
    setBusy(false)
  }
})

document.querySelector('#remember').addEventListener('click', async () => {
  const text = input.value.trim()
  if (!text) return addMessage('system', '先输入需要长期记住的内容。')
  try {
    await window.companion.remember({ content: text, tags: ['manual'], confidence: 1 })
    input.value = ''
    addMessage('system', '已写入当前 Profile 的长期记忆。')
  } catch (error) {
    addMessage('system', `记忆失败：${cleanError(error)}`)
  }
})

document.querySelector('#close').addEventListener('click', () => window.companion.closeChat())
document.querySelector('#minimize').addEventListener('click', () => window.companion.closeChat())

const modeToggleButton = document.querySelector('#mode-toggle')

async function updateModeToggle() {
  try {
    const rpStatus = await window.companion.getRpStatus()
    currentChatMode = rpStatus.mode || 'task'
    const label = modeToggleButton.querySelector('span')
    if (currentChatMode === 'rp') {
      label.textContent = 'RP 模式'
      modeToggleButton.classList.add('active')
    } else {
      label.textContent = '任务模式'
      modeToggleButton.classList.remove('active')
    }
    modeToggleButton.style.display = rpStatus.configured ? '' : 'none'
    renderHistory(currentChatMode)
  } catch {
    modeToggleButton.style.display = 'none'
  }
}

modeToggleButton?.addEventListener('click', async () => {
  const newMode = currentChatMode === 'task' ? 'rp' : 'task'
  const result = await window.companion.setChatMode(newMode)
  currentChatMode = result.mode
  renderHistory(currentChatMode)
  const label = modeToggleButton.querySelector('span')
  if (result.mode === 'rp') {
    label.textContent = 'RP 模式'
    modeToggleButton.classList.add('active')
    addMessage('system', '已切换到 RP 模式。RP 记忆与任务记忆隔离。')
  } else {
    label.textContent = '任务模式'
    modeToggleButton.classList.remove('active')
    addMessage('system', '已切换到任务模式。Hermes 工具可用。')
  }
})

window.companion.onFullChatTransfer?.(async payload => {
  if (payload?.mode && payload.mode !== currentChatMode) {
    const result = await window.companion.setChatMode(payload.mode)
    currentChatMode = result.mode
    await updateModeToggle()
  }
  input.value = String(payload?.text || '').slice(0, 8000)
  input.focus()
})

window.companion.onProactive(action => {
  addMessage('assistant', action.message)
  void window.companion.setPetMotion('proactive').catch(() => false)
  if (shouldSpeakProactive({ proactiveVoice: proactiveVoiceEnabled, speakerEnabled })) void speakStandalone(action.message)
})

function renderProactivePreferences() {
  proactiveToggleButton.classList.toggle('active', proactiveEnabled)
  proactiveToggleButton.setAttribute('aria-pressed', String(proactiveEnabled))
  proactiveVoiceButton.classList.toggle('active', proactiveVoiceEnabled)
  proactiveVoiceButton.setAttribute('aria-pressed', String(proactiveVoiceEnabled))
}

proactiveToggleButton.addEventListener('click', async () => {
  const preferences = await window.companion.setProactivePreferences({ enabled: !proactiveEnabled })
  proactiveEnabled = preferences.enabled
  proactiveVoiceEnabled = preferences.voice
  renderProactivePreferences()
})
proactiveVoiceButton.addEventListener('click', async () => {
  const preferences = await window.companion.setProactivePreferences({ voice: !proactiveVoiceEnabled })
  proactiveEnabled = preferences.enabled
  proactiveVoiceEnabled = preferences.voice
  renderProactivePreferences()
})
proactiveNowButton.addEventListener('click', () => void window.companion.triggerProactiveNow())
window.addEventListener('beforeunload', () => {
  stopPlayback()
  void releaseCapture()
})

async function boot() {
  installCompanionViews()
  installWorkbenchControls()
  applyWorkspacePreferences(await window.companion.getWorkspacePreferences())
  updateVoice({ type: 'stop' })
  const [status, capabilities, proactivePreferences] = await Promise.all([
    window.companion.getAgentStatus(),
    window.companion.getVoiceCapabilities(),
    window.companion.getProactivePreferences()
  ])
  voiceCapabilities = capabilities
  proactiveEnabled = proactivePreferences.enabled
  proactiveVoiceEnabled = proactivePreferences.voice
  renderProactivePreferences()
  statusText.textContent = status.api
    ? `Hermes 在线 / ${status.profile}${status.qqConfigured ? ' / QQ 已配置' : ' / QQ 待配置'}`
    : 'Hermes API 离线'
  pulse.classList.toggle('offline', !status.api)
  speakerButton.classList.toggle('active', speakerEnabled)
  speakerButton.setAttribute('aria-pressed', String(speakerEnabled))
  backgroundVoiceButton.classList.toggle('active', backgroundVoiceEnabled)
  backgroundVoiceButton.setAttribute('aria-pressed', String(backgroundVoiceEnabled))
  await updateModeToggle()
  const preferredMicrophone = await refreshMicrophoneList().catch(() => null)
  transcript.textContent = capabilities.asr && capabilities.tts
    ? `语音就绪 · ${preferredMicrophone?.label || '未选择麦克风'} · ${capabilities.engine}${capabilities.realtime?.configured ? ` · ${capabilities.realtime.model}` : ' · 本地识别模式'}`
    : '语音后端未就绪，请检查 Hermes Python 环境'
  if (backgroundVoiceEnabled) await startCall()
}

boot().catch(error => {
  statusText.textContent = '初始化失败'
  pulse.classList.add('offline')
  addMessage('system', cleanError(error))
})

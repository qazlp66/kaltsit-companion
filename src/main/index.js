import { app, BrowserWindow, Menu, Tray, desktopCapturer, dialog, ipcMain, nativeImage, powerMonitor, screen } from 'electron'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'
import { access, copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { createWindowOptions, clampWindowPosition } from './window-config.js'
import { clampFloatingPosition, createMiniWindowOptions, miniWindowSize, positionMiniWindow } from './mini-window-config.js'
import { BondStore } from './bond-store.js'
import { applyBondAction } from '../core/progression.js'
import { validateModel3 } from './live2d-validator.js'
import { HermesBridgeServer } from './hermes-bridge-server.js'
import { parseProfileName, profileDescriptorName } from '../core/profile.js'
import { MemoryStore } from './memory-store.js'
import { HermesAgentClient, selectAgentModel } from './hermes-agent-client.js'
import { OllamaVoiceClient } from './ollama-voice-client.js'
import { routeVoiceReply, shouldUseLocalVoice, resolveVoiceRoute } from './voice-agent-router.js'
import { chooseProactiveAction, findDueTimemapEntry, shouldAutoScreenGlance } from '../core/proactive-policy.js'
import { ProactiveStore } from './proactive-store.js'
import { TimemapStore } from './timemap-store.js'
import { VoiceBackend } from './voice-backend.js'
import { CredentialPool } from './credential-pool.js'
import { realtimeCredentialsFromEnv } from './realtime-config.js'
import { RealtimeSessionBroker } from './realtime-session-broker.js'
import { RPBridgeClient } from './rp-bridge-client.js'
import { ActivityTracker } from './activity-tracker.js'
import { MemoryHubClient, formatMemoryContext, mergeVisibleMemories, parseMemoryDirective } from './memory-hub-client.js'
import { PET_MOTIONS } from '../core/pet-motion-state.js'
import { normalizePetScale, petWindowSizeForScale } from '../core/pet-scale.js'
import { ConversationContext } from './conversation-context.js'
import { WorkspacePreferencesStore } from './workspace-preferences-store.js'
import { ChatSessionStore } from './chat-session-store.js'
import { decideToolPermission, inferUserToolRequest } from '../core/tool-permissions.js'
import { CompanionCoreStore } from './companion-core-store.js'
import { migrateCompanionCore } from './companion-core-migration.js'
import { composeCompanionPrompt } from './companion-prompt-composer.js'
import { chooseReunion } from '../core/reunion-policy.js'
import { SharedLifeStore } from './shared-life-store.js'
import { LifeSimulationStore } from './life-simulation-store.js'
import { CompanionJournalStore } from './companion-journal-store.js'
import { CompanionJournalService } from './companion-journal-service.js'
import { chooseLifeActivity, settleOfflineLife } from '../core/life-simulation.js'
import { decideRealityLink, normalizeRealityLinkPermissions, recordRealityAccess } from '../core/reality-link-permissions.js'
import { normalizeGift } from '../core/gift.js'
import { createDatePlan } from '../core/date-plan.js'
import { reduceDatePlan } from '../core/date-reducer.js'
import { extractSharedEvent } from '../core/shared-event-extractor.js'
import { anniversaryCandidate, shouldRecallAnniversary } from '../core/anniversary-policy.js'
import { normalizeCompanionEvent } from '../core/companion-event.js'
import { loadOptionalHermesEnv } from './hermes-env-loader.js'
import { resolveDateRealityPermission } from '../core/date-reality-permission.js'
import { chooseReturnGift } from '../core/gift-policy.js'
import { deletionReferences } from '../core/deletion-references.js'
import { completionCompanionEvent } from '../core/interaction-completion.js'
import { WorldbookStore } from './worldbook-store.js'
import { ConfigPresetStore } from './config-preset-store.js'
import { matchCompanionWorldbooks } from '../core/companion-worldbook.js'
import { applyJournalFeedback, chooseJournalTrigger } from '../core/journal-engine.js'
import { getTimeContext } from '../core/time-context.js'
import { getSeasonalContext } from '../core/seasonal-context.js'
import { chooseIdleBehavior } from '../core/idle-behavior.js'
import { resolveTouchFeedback } from '../core/touch-feedback.js'
import { chooseRandomEvent } from '../core/random-events.js'
import { detectMilestones } from '../core/milestones.js'
import { createDream } from '../core/dream-engine.js'
import { decayJealousy, detectJealousy } from '../core/jealousy-detector.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
if (process.env.COMPANION_USER_DATA_PATH) app.setPath('userData', process.env.COMPANION_USER_DATA_PATH)
const profile = parseProfileName(process.argv, process.env.COMPANION_PROFILE)
if (profile !== 'default') {
  app.setPath('userData', join(app.getPath('userData'), 'profiles', profile))
}
let mainWindow = null
let chatWindow = null
let miniWindow = null
let miniCollapsed = true
let miniAnchor = null
let tray = null
let clickThrough = false
let bondStore = null
let legacyBondStore = null
let memoryStore = null
let bridgeServer = null
let bridgeDescriptor = null
let agentClient = null
let localVoiceClient = null
let proactiveStore = null
let timemapStore = null
let agentAbort = null
let lastVisionAt = 0
let lastAutoGlanceAt = 0
let proactiveTimer = null
let heartbeatTimer = null
let activityTracker = null
let qqConfigured = false
let voiceBackend = null
let realtimeBroker = null
let rpBridge = null
let memoryHub = null
let chatMode = 'task'
let workspacePreferencesStore = null
let chatSessionStore = null
let companionCoreStore = null
let sharedLifeStore = null
let lifeSimulationStore = null
let companionJournalStore = null
let companionJournalService = null
let worldbookStore = null
let configPresetStore = null
let lastLifeTickAt = 0
let lastExtensionSnapshot = null
const activeSpeechStreams = new Map()
const conversationContext = new ConversationContext({ maxTurns: 8, maxMessageChars: 1200 })

const CHARACTER_PROMPT = `你是凯尔希，一位冷静、专业但会持续关心用户状态的桌面陪伴者。用中文自然交流，避免客服腔。回答应简洁直接；需要工具时可以使用 Hermes 工具。不要声称看到了未提供的屏幕，也不要编造已经执行的动作。`

const RP_CHARACTER_PROMPT = `你是凯尔希，罗德岛的医疗干员。此刻不在工作任务中，而是与博士的私人时间。保持冷静专业但更放松，可以流露个人情感。RP记忆与任务记忆完全隔离。`

async function memoryPrompt(query, mode = 'task') {
  const reader = mode === 'rp' ? 'desktop-rp' : 'desktop-task'
  const [relevant, allVisible] = memoryHub?.configured
    ? await Promise.all([
        memoryHub.search({ reader, query, limit: 12 }),
        memoryHub.search({ reader, query: '', limit: 50 })
      ])
    : [[], []]
  const shared = mergeVisibleMemories(relevant, allVisible)
  const local = mode === 'task' ? await memoryStore.search(query, { limit: 8 }) : []
  const localBlock = local.length
    ? `【桌宠任务本地记忆】\n${local.map(item => `- ${item.content}`).join('\n')}`
    : ''
  const hubBlock = formatMemoryContext(shared)
  const base = mode === 'rp' ? RP_CHARACTER_PROMPT : CHARACTER_PROMPT
  const context = [hubBlock, localBlock].filter(Boolean).join('\n\n')
  const memoryBase = context ? `${base}\n\n以下记忆已按来源分区；不得把私有分区误称为其他渠道经历：\n${context}` : base
  const coreState = companionCoreStore ? await companionCoreStore.load() : {}
  const sharedLife = sharedLifeStore ? await sharedLifeStore.snapshot() : {}
  const preferences = workspacePreferencesStore ? await workspacePreferencesStore.load() : { rp: { worldbook_presets: [] } }
  const selected = new Set(preferences.rp.worldbook_presets || [])
  const worldbooks = worldbookStore ? (await worldbookStore.list()).filter(book => book.type === 'identity' || selected.has(book.id)) : []
  const matchedWorldbooks = matchCompanionWorldbooks({ text: query, mode, worldbooks, context: { relationshipStage: coreState.relationship?.stage, activity: coreState.life?.activity } })
  const timeContext = getTimeContext(new Date())
  const seasonalContext = getSeasonalContext(new Date())
  const idleBehavior = chooseIdleBehavior({ emotion: coreState.emotion, timeContext, life: coreState.life })
  const jealousy = typeof query === 'string' ? detectJealousy({ text: query, possessiveness: coreState.expression?.possessivenessExpression, boundary: coreState.relationship?.boundary, now: new Date() }) : null
  const dream = lastExtensionSnapshot?.dream && (mode === 'rp' || lastExtensionSnapshot.dream.journalScope !== 'rp-private') ? lastExtensionSnapshot.dream : null
  return composeCompanionPrompt({ basePrompt: memoryBase, mode, coreState, sharedLife, matchedWorldbooks, timeContext, seasonalContext, idleBehavior, dream, jealousy })
}

function sendHermesEvent(event) {
  mainWindow?.webContents.send('companion:hermes-event', event)
  void captureE2EState(event.type)
}

async function captureE2EState(type) {
  const dir = process.env.COMPANION_E2E_DIR
  if (!dir || !mainWindow || !['hermes.connected', 'hermes.disconnected'].includes(type)) return
  await new Promise(resolve => setTimeout(resolve, 350))
  if (!mainWindow || mainWindow.isDestroyed()) return
  await mkdir(dir, { recursive: true })
  const image = await mainWindow.webContents.capturePage()
  const name = type === 'hermes.connected' ? 'hermes-online.png' : 'hermes-offline.png'
  await writeFile(join(dir, name), image.toPNG())
}

async function handleHermesEvent(event) {
  sendHermesEvent(event)
  if (event.type !== 'response.completed') return
  const now = new Date()
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const result = applyBondAction(await legacyBondStore.load(), 'task', date)
  await legacyBondStore.save(result.state)
  if (!result.capped) await recordCompanionFact({ type: 'task.completed', source: 'tool', scope: 'task', timestamp: now, metadata: { origin: 'hermes' } })
  result.state = await bondStore.load()
  await legacyBondStore.save(result.state)
  mainWindow?.webContents.send('companion:state-changed', result.state)
}

async function startBridge() {
  const token = randomBytes(32).toString('hex')
  bridgeServer = new HermesBridgeServer({
    token,
    onConnect: () => sendHermesEvent({ type: 'hermes.connected', timestamp: Date.now() }),
    onDisconnect: () => sendHermesEvent({ type: 'hermes.disconnected', timestamp: Date.now() }),
    onEvent: event => { void handleHermesEvent(event) }
  })
  const address = await bridgeServer.start(0)
  const base = process.env.LOCALAPPDATA || app.getPath('userData')
  const dir = join(base, 'KaltsitCompanion')
  bridgeDescriptor = join(dir, profileDescriptorName(profile))
  await mkdir(dir, { recursive: true })
  await writeFile(bridgeDescriptor, JSON.stringify({ protocol: 1, host: '127.0.0.1', port: address.port, token }, null, 2), { mode: 0o600 })
}

function cubismCorePath() {
  return join(app.getPath('userData'), 'live2d', 'live2dcubismcore.min.js')
}

async function configuredCoreUrl() {
  try {
    await access(cubismCorePath())
    return pathToFileURL(cubismCorePath()).href
  } catch {
    return null
  }
}

if (process.env.COMPANION_ALLOW_MULTIPLE !== '1' && !app.requestSingleInstanceLock()) app.quit()

function assetUrl(name) {
  const allowed = new Set(['mascot.webp', 'mascot-actions.webp', 'mascot-actions-cute.webp', 'mascot-actions-move.webp'])
  if (!allowed.has(name)) throw new Error('Asset is not allowed')
  return pathToFileURL(join(root, 'assets', name)).href
}

async function loadHermesEnv() {
  const hermesHome = join(process.env.LOCALAPPDATA || app.getPath('appData'), 'hermes')
  return loadOptionalHermesEnv(join(hermesHome, '.env'))
}

async function createAgentClient(env) {
  qqConfigured = Boolean(env.QQ_APP_ID && env.QQ_CLIENT_SECRET)
  return new HermesAgentClient({
    endpoint: `http://${env.API_SERVER_HOST || '127.0.0.1'}:${env.API_SERVER_PORT || '8642'}`,
    key: env.API_SERVER_KEY,
    model: selectAgentModel(env.API_SERVER_MODEL),
    sessionKey: `kaltsit-companion:${profile}`
  })
}

async function learnExplicitMemory(text, mode = 'task') {
  const cleaned = String(text || '').trim().slice(0, 500)
  const reader = mode === 'rp' ? 'desktop-rp' : 'desktop-task'
  const directive = parseMemoryDirective(cleaned, reader)
  if (directive) {
    await memoryHub?.remember({
      scope: directive.scope,
      content: directive.content,
      source: mode === 'rp' ? 'desktop-rp' : 'desktop-task',
      confidence: 1,
      sensitivity: directive.scope === 'shared' ? 'low' : 'private'
    })
    if (mode === 'task' && directive.scope === 'desktop-task') {
      await memoryStore.remember({ content: directive.content, tags: ['conversation', 'explicit'], confidence: 1 })
    }
    return directive
  }
  if (mode !== 'task') return null
  if (!/^(记住[：:]?|我喜欢|我不喜欢|我习惯|以后请|以后不要)/.test(cleaned)) return null
  await memoryStore.remember({ content: cleaned.replace(/^记住[：:]?\s*/, ''), tags: ['conversation', 'learned'], confidence: 0.9 })
  return null
}

async function runAgent(userContent, queryText, { voice = false } = {}) {
  await proactiveStore.recordActivity()
  await timemapStore.recordInteraction('chat')
  agentAbort?.abort()
  agentAbort = new AbortController()
  const mode = chatMode
  const memoryContent = await memoryPrompt(queryText, mode)
  const systemContent = voice
    ? `${memoryContent}\n这是实时语音对话。先直接回应用户，不要复述问题；默认1-3句、60字以内，口语自然，不使用Markdown，只有用户明确要求时才展开。`
    : memoryContent
  const messages = [
    { role: 'system', content: systemContent },
    ...conversationContext.messages(mode),
    { role: 'user', content: userContent }
  ]
  const response = (voice || shouldUseLocalVoice(queryText))
    ? (await routeVoiceReply({
        messages,
        query: queryText,
        localClient: localVoiceClient,
        hermesClient: agentClient,
        signal: agentAbort.signal
      })).reply
    : await agentClient.chat(messages, { signal: agentAbort.signal }).catch((error) => {
      if (error?.name === 'AbortError' || agentAbort.signal.aborted) throw error
      return '当前高级操作服务暂时不可用，无法执行需要工具的请求。普通聊天可以继续使用。'
    })
  if (typeof userContent === 'string') conversationContext.record(mode, userContent, response)
  await learnExplicitMemory(queryText, mode)
  await recordCompletedInteraction({ mode, voice })
  return response
}

async function streamAgent(userContent, queryText, { voice = false, onEvent = () => {} } = {}) {
  await proactiveStore.recordActivity()
  await timemapStore.recordInteraction('chat')
  agentAbort?.abort()
  agentAbort = new AbortController()
  const mode = chatMode
  if (mode !== 'task') throw new Error('RP 模式不能隐式调用任务工具')
  const memoryContent = await memoryPrompt(queryText, mode)
  const systemContent = voice
    ? `${memoryContent}\n这是实时语音工具任务。使用真实工具完成请求；最终用简洁自然中文汇总，不要朗读原始参数或凭据。`
    : memoryContent
  const messages = [
    { role: 'system', content: systemContent },
    ...conversationContext.messages(mode),
    { role: 'user', content: userContent }
  ]
  let response = ''
  for await (const event of agentClient.runEventStream(messages, { signal: agentAbort.signal })) {
    onEvent(event)
    if (event.type === 'text.delta') response += event.text
    if (event.type === 'response.completed' && event.text) response = event.text
    if (event.type === 'response.error') throw new Error(event.error)
  }
  response = response.trim()
  if (!response) throw new Error('Hermes Agent 未返回最终回复')
  conversationContext.record(mode, userContent, response)
  await learnExplicitMemory(queryText, mode)
  await recordCompletedInteraction({ mode, voice, tool: true })
  return response
}

async function createNaturalProactiveMessage(action, now = new Date()) {
  try {
    const systemContent = await memoryPrompt(action.message, chatMode)
    const response = await agentClient.chat([
      { role: 'system', content: `${systemContent}\n你正在主动和博士说话。结合当前时间，用凯尔希语气说一句自然、简短、具体的中文，不超过60字，不要解释这是主动消息。` },
      { role: 'user', content: `当前时间：${now.toLocaleString('zh-CN')}。触发原因：${action.message}` }
    ])
    const text = String(response || '').trim().slice(0, 180)
    if (!text || /^HTTP\s+\d{3}\b|not supported|unauthorized/i.test(text)) return action.fallbackMessage || action.message
    return text
  } catch { return action.fallbackMessage || action.message }
}

async function capturePrimaryScreen() {
  const display = screen.getPrimaryDisplay()
  const sources = await desktopCapturer.getSources({
    types: ['screen'], thumbnailSize: { width: 1600, height: 1000 }, fetchWindowIcons: false
  })
  const source = sources.find(item => String(item.display_id) === String(display.id)) || sources[0]
  if (!source || source.thumbnail.isEmpty()) throw new Error('无法捕获主屏幕')
  return source.thumbnail.toDataURL()
}

function rendererActivitySummary(activity = {}) {
  const tier = ['idle', 'secret', 'hide', 'browser', 'show'].includes(activity.tier) ? activity.tier : 'idle'
  const statusText = tier === 'browser' ? '正在浏览网页' : tier === 'secret' ? '正在处理私密事务' : tier === 'hide' ? '正在使用通讯工具' : tier === 'show' ? `正在使用${String(activity.label || '应用').slice(0, 60)}` : '无活动'
  return { tier, statusText, timestamp: Number(activity.timestamp) || Date.now() }
}

async function realityPermissions() {
  return normalizeRealityLinkPermissions((await workspacePreferencesStore.load()).companion.realityLinks)
}

async function consumeRealityAccess(capability, reason) {
  const permissions = await realityPermissions()
  const decision = decideRealityLink(permissions, { capability })
  if (!decision.allowed) return false
  const updated = recordRealityAccess(permissions, { capability, reason })
  await workspacePreferencesStore.patch({ companion: { realityLinks: updated } })
  return true
}

async function advanceLifeSimulation({ offline = false } = {}) {
  const now = new Date()
  const core = await companionCoreStore.load()
  const shared = await sharedLifeStore.snapshot()
  const stored = await lifeSimulationStore.load()
  const offlineHours = offline && stored.updatedAt ? Math.max(0, (now.getTime() - new Date(stored.updatedAt).getTime()) / 3_600_000) : 0
  let fragments = stored.fragments || []
  if (offline && stored.updatedAt) {
    const settled = settleOfflineLife({ from: stored.updatedAt, to: now, dailyLimit: 3, maxDays: 3, energy: core.life.energy })
    fragments = [...fragments, ...settled].slice(-100)

  }
  const current = chooseLifeActivity({ now, energy: core.life.energy, emotion: core.emotion, independence: core.expression.independence, sharedSchedules: shared.schedules })
  await companionCoreStore.mutate(state => { state.life = { ...state.life, ...current, energy: Math.max(0, 100 - state.emotion.fatigue) } })
  await lifeSimulationStore.save({ ...stored, ...current, energy: Math.max(0, 100 - core.emotion.fatigue), fragments })
  const extensions = await extensionSnapshot(now, { offlineHours })
  if (extensions.dream) {
    await companionCoreStore.mutate(state => { state.extensions.dreams = [...(state.extensions.dreams || []), extensions.dream].slice(-30) })
    await companionJournalService.triggerJournalWrite({ type: 'dream-journal', promptContext: extensions.dream.text, sourceRefs: extensions.dream.sourceRefs, journalScope: extensions.dream.journalScope }, { companionState: core, now, journalScope: extensions.dream.journalScope, allowGeneration: false })
  }
  lastLifeTickAt = now.getTime()
  return current
}

async function maybeWriteJournal(now = new Date()) {
  const journalState = await companionJournalStore.load()
  if (!journalState.enabled) return null
  const [core, life] = await Promise.all([companionCoreStore.load(), lifeSimulationStore.load()])
  const events = (core.events || []).filter(record => record.event?.scope !== 'rp-private').map(record => ({
    id: record.event?.id,
    type: record.event?.type,
    title: record.event?.metadata?.title || record.event?.metadata?.summary || record.event?.type,
    summary: record.event?.metadata?.summary,
    timestamp: record.event?.timestamp || record.appliedAt
  })).filter(event => event.id && event.type)
  const today = now.toLocaleDateString('en-CA')
  const interactionToday = events.some(event => {
    const date = new Date(event.timestamp)
    return Number.isFinite(date.getTime()) && date.toLocaleDateString('en-CA') === today && ['chat.completed', 'voice.completed', 'touch.accepted', 'care.received', 'date.completed', 'intimacy.accepted'].includes(event.type)
  })
  const latestFragment = [...(life.fragments || [])].reverse().find(fragment => fragment?.id && !journalState.entries.some(entry => entry.sourceRefs?.includes(fragment.id)))
  const trigger = chooseJournalTrigger({
    now,
    companionState: core,
    recentEvents: events.slice(-50),
    existingEntries: journalState.entries,
    interactionToday,
    lifeFragment: latestFragment,
    fragmentSequence: life.fragments?.length || 0
  })
  if (!trigger) return null
  const entry = await companionJournalService.triggerJournalWrite(trigger, { companionState: core, now })
  await companionCoreStore.mutate(state => {
    const feedback = applyJournalFeedback(state.emotion, trigger.type)
    state.emotion = { ...state.emotion, ...feedback, updatedAt: now.toISOString() }
  })
  chatWindow?.webContents.send('companion:journal:written', { id: entry.id, type: entry.type, title: entry.title })
  return entry
}

async function recordCompanionFact(input) {
  const event = normalizeCompanionEvent({ ...input, id: input.id || `evt-${randomBytes(12).toString('hex')}` })
  const applied = await companionCoreStore.applyEvent(event)
  if (applied.duplicate) return { event, applied, sharedEvent: null }
  const milestoneState = applied.state?.milestones || { unlocked: [] }
  const counters = {
    chat: applied.state?.events?.filter(record => record.event?.type === 'chat.completed').length || 0,
    days: 0,
    hours: 0
  }
  const milestones = detectMilestones({ state: milestoneState, event, counters })
  if (milestones.length) {
    await companionCoreStore.mutate(state => {
      state.milestones = { unlocked: [...new Set([...(state.milestones?.unlocked || []), ...milestones.map(item => item.id)])], recent: milestones, updatedAt: event.timestamp }
    })
    for (const item of milestones) await sharedLifeStore.create('timeline', { title: `里程碑：${item.title}`, sourceEventId: event.id, occurredAt: event.timestamp })
  }
  const candidateEvents = [event]
  if (applied.stageChange) {
    const stageEvent = normalizeCompanionEvent({ id: `stage-${event.id}-${applied.stageChange.to}`, type: 'relationship.stage', source: 'rule', scope: 'global', timestamp: event.timestamp, metadata: { title: `关系阶段：${applied.stageChange.to}`, from: applied.stageChange.from, to: applied.stageChange.to } })
    await companionCoreStore.applyEvent(stageEvent)
    candidateEvents.push(stageEvent)
  }
  const snapshot = await sharedLifeStore.snapshot()
  let sharedEvent = null
  const existingSourceEventIds = snapshot.events.map(item => item.sourceEventId)
  for (const candidateEvent of candidateEvents) {
    const candidate = extractSharedEvent(candidateEvent, { existingSourceEventIds })
    if (!candidate) continue
    const created = await sharedLifeStore.create('events', candidate)
    await sharedLifeStore.create('timeline', { title: created.title, entityId: created.id, sourceEventId: candidateEvent.id, occurredAt: candidate.occurredAt })
    existingSourceEventIds.push(candidateEvent.id)
    if (!sharedEvent || candidateEvent.id === event.id) sharedEvent = created
  }
  return { event, applied, sharedEvent, milestones }
}

async function extensionSnapshot(now = new Date(), { offlineHours = 0 } = {}) {
  const [core, shared, life, journal] = await Promise.all([companionCoreStore.load(), sharedLifeStore.snapshot(), lifeSimulationStore.load(), companionJournalStore.load()])
  const timeContext = getTimeContext(now)
  const seasonalContext = getSeasonalContext(now)
  const idleBehavior = chooseIdleBehavior({ emotion: core.emotion, timeContext, life: core.life })
  const dreamsToday = journal.entries.filter(entry => entry.type === 'dream-journal' && entry.createdAt.slice(0, 10) === now.toISOString().slice(0, 10)).length
  const dream = createDream({ now, offlineHours, dreamsToday, mode: 'daily', emotion: core.emotion, recentEvents: shared.events.slice(-10) })
  const jealousy = decayJealousy(core.extensions?.jealousy, now)
  lastExtensionSnapshot = { timeContext, seasonalContext, idleBehavior, dream, jealousy, milestones: core.milestones || { unlocked: [] }, at: now.toISOString() }
  return structuredClone(lastExtensionSnapshot)
}

async function recordCompletedInteraction(input = {}) {
  const fact = await recordCompanionFact({ ...completionCompanionEvent(input), timestamp: new Date() })
  if (input.voice) {
    const shared = await sharedLifeStore.snapshot()
    if (!shared.anniversaries.some(item => item.type === 'first-voice')) {
      const candidate = anniversaryCandidate({ id: fact.event.id, type: 'first-voice', title: '第一次语音对话', occurredAt: fact.event.timestamp }, { existingSourceEventIds: shared.anniversaries.map(item => item.sourceEventId) })
      if (candidate) await sharedLifeStore.create('anniversaries', candidate)
    }
  }
  const proactive = await proactiveStore.load()
  if (proactive.lastProactiveAt && Date.now() - Number(proactive.lastProactiveAt) <= 4 * 3_600_000) {
    await recordCompanionFact({ type: 'proactive.responded', source: 'rule', scope: input.mode === 'rp' ? 'rp-private' : 'daily', timestamp: new Date(), metadata: { responseTo: 'recent-proactive' } })
  }
  return fact
}

function requireChatSender(event) {
  if (!chatWindow || event.sender !== chatWindow.webContents) throw new Error('Companion data is restricted to the full chat window')
}

async function toggleChatWindow() {
  if (!chatWindow || chatWindow.isDestroyed()) { await createChatWindow(); return true }
  if (chatWindow.isVisible()) chatWindow.hide()
  else {
    chatWindow.show()
    chatWindow.focus()
  }
  return true
}

function syncMiniChatWindow() {
  if (!mainWindow || mainWindow.isDestroyed() || !miniWindow || miniWindow.isDestroyed()) return false
  const miniBounds = miniWindow.getBounds()
  if (miniAnchor) {
    const area = screen.getDisplayNearestPoint(miniAnchor).workArea
    const position = clampFloatingPosition(miniAnchor, miniBounds, area)
    miniAnchor = position
    miniWindow.setPosition(position.x, position.y)
    return true
  }
  const petBounds = mainWindow.getBounds()
  const area = screen.getDisplayNearestPoint({ x: petBounds.x, y: petBounds.y }).workArea
  const position = positionMiniWindow(petBounds, miniBounds, area)
  miniWindow.setPosition(position.x, position.y)
  return true
}

function moveMiniChatWindow(payload = {}) {
  if (!miniWindow || miniWindow.isDestroyed()) return { moved: false }
  const x = Math.round(Number(payload.x))
  const y = Math.round(Number(payload.y))
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { moved: false }
  const bounds = miniWindow.getBounds()
  const area = screen.getDisplayNearestPoint({ x, y }).workArea
  const position = clampFloatingPosition({ x, y }, bounds, area)
  miniAnchor = position
  miniWindow.setPosition(position.x, position.y)
  return { moved: true, ...position }
}

async function createMiniChatWindow({ collapsed = miniCollapsed } = {}) {
  miniCollapsed = Boolean(collapsed)
  if (miniWindow && !miniWindow.isDestroyed()) {
    setMiniChatCollapsed(miniCollapsed)
    syncMiniChatWindow()
    return miniWindow
  }
  const preload = join(root, 'src', 'preload', 'index.cjs')
  miniWindow = new BrowserWindow(createMiniWindowOptions(preload))
  miniWindow.setAlwaysOnTop(true, 'pop-up-menu')
  await miniWindow.loadFile(join(root, 'src', 'mini-chat', 'index.html'))
  setMiniChatCollapsed(miniCollapsed)
  miniWindow.showInactive()
  if (!miniCollapsed) miniWindow.focus()
  miniWindow.on('closed', () => { miniWindow = null; miniCollapsed = true })
  return miniWindow
}

async function toggleMiniChatWindow() {
  if (!miniWindow || miniWindow.isDestroyed()) {
    await createMiniChatWindow({ collapsed: false })
    return true
  }
  if (!miniWindow.isVisible()) miniWindow.show()
  setMiniChatCollapsed(!miniCollapsed)
  if (!miniCollapsed) miniWindow.focus()
  return true
}

function setMiniChatCollapsed(collapsed) {
  miniCollapsed = Boolean(collapsed)
  if (!miniWindow || miniWindow.isDestroyed()) return { collapsed: miniCollapsed, visible: false }
  const size = miniWindowSize(miniCollapsed)
  miniWindow.setBounds({ ...miniWindow.getBounds(), ...size })
  syncMiniChatWindow()
  miniWindow.webContents.send('companion:mini-chat:collapsed', miniCollapsed)
  return { collapsed: miniCollapsed, visible: miniWindow.isVisible() }
}

async function openFullChatWindow(transfer = {}) {
  const target = await createChatWindow()
  target.show()
  target.focus()
  const text = String(transfer?.text || '').trim().slice(0, 8000)
  const mode = transfer?.mode === 'rp' ? 'rp' : 'task'
  if (text) target.webContents.send('companion:full-chat:transfer', { text, mode })
  miniWindow?.hide()
  return true
}

async function createChatWindow() {
  if (chatWindow && !chatWindow.isDestroyed()) return chatWindow
  const petBounds = mainWindow?.getBounds() || { x: 0, y: 0, width: 360, height: 540 }
  const area = screen.getDisplayNearestPoint({ x: petBounds.x, y: petBounds.y }).workArea
  const width = 980
  const height = 640
  let x = petBounds.x - width - 10
  if (x < area.x) x = petBounds.x + petBounds.width + 10
  x = Math.max(area.x, Math.min(x, area.x + area.width - width))
  const y = Math.max(area.y, Math.min(petBounds.y, area.y + area.height - height))
  chatWindow = new BrowserWindow({
    width, height, x, y, frame: false, transparent: true, alwaysOnTop: true,
    resizable: true, minWidth: 720, minHeight: 500, show: false,
    backgroundColor: '#00000000', paintWhenInitiallyHidden: true,
    webPreferences: { preload: join(root, 'src', 'preload', 'index.cjs'), contextIsolation: true, sandbox: false, nodeIntegration: false, backgroundThrottling: false }
  })
  chatWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === 'media' && webContents === chatWindow.webContents)
  })
  chatWindow.webContents.session.setPermissionCheckHandler((webContents, permission) => {
    return permission === 'media' && webContents === chatWindow.webContents
  })
  chatWindow.setAlwaysOnTop(true, 'pop-up-menu')
  await chatWindow.loadFile(join(root, 'src', 'chat', 'index.html'))
  chatWindow.show()
  chatWindow.focus()
  chatWindow.on('closed', () => { chatWindow = null })
  return chatWindow
}

function startProactiveScheduler() {
  const check = async () => {
    const now = new Date()
    const persisted = await proactiveStore.load()
    if (!persisted.preferences.enabled) return
    const core = await companionCoreStore.load()
    const sharedLife = await sharedLifeStore.snapshot()
    const anniversary = sharedLife.anniversaries.find(item => shouldRecallAnniversary(item, { proactiveEnabled: persisted.preferences.enabled, now }))
    if (anniversary) {
      await sharedLifeStore.update('anniversaries', anniversary.id, { lastRecalledAt: now.toISOString() })
      await recordCompanionFact({ type: 'shared.anniversary', source: 'rule', scope: 'global', timestamp: now, metadata: { title: anniversary.title, anniversaryId: anniversary.id } })
      await proactiveStore.recordPrompt(now)
      const action = { type: 'partner.anniversary', priority: 'normal', message: `今天是“${anniversary.title}”留下纪念的日子。我记得，也愿意和你再说说它。` }
      mainWindow?.webContents.send('companion:proactive', action)
      chatWindow?.webContents.send('companion:proactive', action)
      return
    }
    const userGift = [...sharedLife.gifts].reverse().find(item => item.source === 'user')
    const lastReturnGift = [...sharedLife.gifts].reverse().find(item => item.source === 'kaltsit')
    const returnGift = userGift ? chooseReturnGift({ love: core.relationship.love, independence: core.expression.independence, lastReturnGiftAt: lastReturnGift?.firstReceivedAt, now }) : null
    if (returnGift) {
      const recorded = await recordCompanionFact({ type: 'gift.returned', source: 'rule', scope: 'global', timestamp: now, metadata: { title: returnGift.name, meaning: returnGift.meaning } })
      await sharedLifeStore.create('gifts', { ...returnGift, sourceEventId: recorded.event.id, linkedEventId: recorded.sharedEvent?.id || null })
      await proactiveStore.recordPrompt(now)
      const action = { type: 'partner.return-gift', priority: 'normal', message: `${returnGift.message}——${returnGift.name}` }
      mainWindow?.webContents.send('companion:proactive', action)
      chatWindow?.webContents.send('companion:proactive', action)
      return
    }
    const idleSeconds = powerMonitor.getSystemIdleTime()
    const action = chooseProactiveAction({
      now: now.toISOString(),
      lastUserActivityAt: new Date(now.getTime() - idleSeconds * 1000).toISOString(),
      lastProactiveAt: persisted.lastProactiveAt ? new Date(persisted.lastProactiveAt).toISOString() : null,
      dailyCount: persisted.dailyCount,
      dailyLimit: persisted.preferences.dailyLimit,
      cooldownMinutes: persisted.preferences.cooldownMinutes,
      timezoneOffsetMinutes: -now.getTimezoneOffset(),
      companion: {
        initiative: core.expression.initiative,
        closeness: core.expression.closeness,
        physicalIntimacyExpression: core.expression.physicalIntimacyExpression,
        possessivenessExpression: core.expression.possessivenessExpression,
        emotionalCareExpression: core.expression.emotionalCareExpression,
        relationshipStage: core.relationship.stage,
        recent: core.proactive.recent,
        openTopic: sharedLife.openTopics.at(-1),
        sharedPlan: sharedLife.schedules.at(-1)
      }
    })
    if (action) {
      await proactiveStore.recordPrompt(now)
      const enriched = { ...action, message: await createNaturalProactiveMessage(action, now), generated: true }
      await companionCoreStore.mutate(state => {
        state.proactive.recent = [...(state.proactive.recent || []), action].slice(-12)
      })
      mainWindow?.webContents.send('companion:proactive', enriched)
      chatWindow?.webContents.send('companion:proactive', enriched)
    } else {
      const randomEvent = chooseRandomEvent({ now, independence: core.expression.independence, love: core.relationship.love, userActive: idleSeconds < 120, recent: core.extensions?.randomEvents })
      if (randomEvent) {
        await companionCoreStore.mutate(state => { state.extensions.randomEvents = [...(state.extensions.randomEvents || []), randomEvent].slice(-50) })
        const enriched = { type: 'partner.life-fragment', priority: 'low', message: randomEvent.message, randomEvent }
        mainWindow?.webContents.send('companion:proactive', enriched)
        chatWindow?.webContents.send('companion:proactive', enriched)
      }
    }
  }
  proactiveTimer = setInterval(check, 5 * 60_000)
}

async function emitStartupReunion() {
  const state = await companionCoreStore.load()
  const closedAt = Math.max(Number(state.proactive.lastClosedAt || 0), Number(state.proactive.lastSeenAt || 0))
  if (!closedAt) return null
  const sharedLife = await sharedLifeStore.snapshot()
  const cycleId = `offline-${closedAt}`
  const reunion = chooseReunion({
    offlineSince: new Date(closedAt), now: new Date(), cycleId,
    handledCycleIds: state.proactive.handledReunionCycles || [],
    openTopics: sharedLife.openTopics,
    sharedPlans: sharedLife.schedules
  })
  if (!reunion) return null
  const action = { type: 'partner.reunion', priority: 'normal', message: reunion.opening, reunion }
  mainWindow?.webContents.send('companion:proactive', action)
  chatWindow?.webContents.send('companion:proactive', action)
  await companionCoreStore.mutate(core => {
    core.proactive.handledReunionCycles = [...(core.proactive.handledReunionCycles || []), cycleId].slice(-20)
  })
  return action
}

function startHeartbeat() {
  const beat = async () => {
    const now = new Date()
    await companionCoreStore.mutate(state => { state.proactive.lastSeenAt = now.getTime() })
    const idleSeconds = powerMonitor.getSystemIdleTime()
    const timemap = await timemapStore.load()
    const entry = findDueTimemapEntry({
      now: now.toISOString(),
      entries: timemap.entries
    })
    if (entry) {
      await timemapStore.recordEntryFired(entry.id, now)
      const action = { type: 'timemap.fire', priority: 'normal', message: entry.message || entry.title, entryId: entry.id }
      mainWindow?.webContents.send('companion:proactive', action)
      chatWindow?.webContents.send('companion:proactive', action)
    }
    const glance = shouldAutoScreenGlance({
      now: now.toISOString(),
      idleSeconds,
      lastGlanceAt: lastAutoGlanceAt ? new Date(lastAutoGlanceAt).toISOString() : null,
      intervalMinutes: 5,
      timezoneOffsetMinutes: -now.getTimezoneOffset()
    })
    const screenDecision = decideRealityLink(await realityPermissions(), { capability: 'screen' })
    if (glance && screenDecision.allowed) {
      lastAutoGlanceAt = now.getTime()
      try {
        const imageUrl = await capturePrimaryScreen()
        await consumeRealityAccess('screen', '自动屏幕概览')
        const result = await runAgent([
          { type: 'text', text: '简要分析当前屏幕：用户在做什么？有什么需要注意的？用一句话总结。' },
          { type: 'image_url', image_url: { url: imageUrl } }
        ], '自动看屏分析')
        mainWindow?.webContents.send('companion:proactive', { type: 'vision.glance', priority: 'low', message: result })
        chatWindow?.webContents.send('companion:proactive', { type: 'vision.glance', priority: 'low', message: result })
      } catch {}
    }
    if (now.getTime() - lastLifeTickAt >= 30 * 60_000) await advanceLifeSimulation()
    await maybeWriteJournal(now)
    const extensions = await extensionSnapshot(now)
    await companionCoreStore.mutate(state => { state.extensions.idleBehavior = extensions.idleBehavior })
    mainWindow?.webContents.send('companion:pet-motion', extensions.idleBehavior.motion)
  }
  heartbeatTimer = setInterval(beat, 60_000)
}

function sendToPet(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return false
  mainWindow.webContents.send(channel, payload)
  return true
}

function installIpc() {
  ipcMain.handle('companion:smoke-action', () => process.env.COMPANION_SMOKE_ACTION || null)
  ipcMain.handle('companion:asset-url', (_event, name) => assetUrl(name))
  ipcMain.handle('companion:state:get', () => bondStore.load())
  ipcMain.handle('companion:core:get', async (event, options = {}) => {
    if (options?.detailed) requireChatSender(event)
    return companionCoreStore.visibleState({
      scope: options?.scope === 'rp' ? 'rp' : options?.scope === 'task' ? 'task' : 'daily',
      detailed: Boolean(options?.detailed)
    })
  })
  ipcMain.handle('companion:extensions:snapshot', event => { requireChatSender(event); return extensionSnapshot(new Date()) })
  ipcMain.handle('companion:touch:apply', async (event, payload = {}) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error('Touch feedback is restricted to the pet window')
    const core = await companionCoreStore.load()
    const zone = String(payload.zone || 'body')
    const dayKey = new Date().toISOString().slice(0, 10)
    const countKey = `${dayKey}:${zone}`
    const touchCount = Number(core.extensions?.touchCounts?.[countKey] || 0) + 1
    const scope = payload.scope === 'rp-private' && chatMode === 'rp' ? 'rp-private' : 'daily'
    const feedback = resolveTouchFeedback({ zone, stage: core.relationship.stage, touchCount, scope, emotion: core.emotion })
    if (!feedback.accepted) return feedback
    await companionCoreStore.mutate(state => {
      state.extensions.touchCounts = { ...(state.extensions.touchCounts || {}), [countKey]: touchCount }
      for (const [key, delta] of Object.entries(feedback.emotionDelta || {})) if (key in state.emotion) state.emotion[key] = Math.max(0, Math.min(100, Number(state.emotion[key]) + Number(delta)))
    })
    await recordCompanionFact({ type: 'touch.accepted', source: 'user', scope, timestamp: new Date(), metadata: { touch: { zone, count: touchCount, reaction: feedback.reaction } } })
    const date = new Date().toLocaleDateString('en-CA')
    const bondResult = applyBondAction(await legacyBondStore.load(), 'touch', date)
    await legacyBondStore.save(bondResult.state)
    mainWindow?.webContents.send('companion:pet-motion', 'touch')
    return { ...feedback, bond: { gained: bondResult.gained, capped: bondResult.capped, state: bondResult.state } }
  })
  ipcMain.handle('companion:shared-life:snapshot', event => { requireChatSender(event); return sharedLifeStore.snapshot() })
  ipcMain.handle('companion:shared-life:create', async (event, payload = {}) => {
    requireChatSender(event)
    const collection = String(payload.collection || '')
    if (!['schedules', 'openTopics'].includes(collection)) throw new Error('不支持创建这种共享记录')
    const title = String(payload.input?.title || '').trim().slice(0, 160)
    if (!title) throw new Error('共享记录需要标题')
    return sharedLifeStore.create(collection, { title, note: String(payload.input?.note || '').trim().slice(0, 500), scheduledAt: String(payload.input?.scheduledAt || '').trim().slice(0, 120), source: 'user' })
  })
  ipcMain.handle('companion:gift:create', async (event, input = {}) => {
    requireChatSender(event)
    const name = String(input.name || '').trim().slice(0, 120)
    const meaning = String(input.meaning || '').trim().slice(0, 500)
    if (!name || !meaning) throw new Error('礼物需要名称和意义')
    const fact = await recordCompanionFact({ type: 'gift.received', source: 'user', scope: 'global', timestamp: new Date(), metadata: { title: name, meaning } })
    return sharedLifeStore.create('gifts', { ...normalizeGift({ ...input, name, meaning, source: 'user', firstReceivedAt: new Date() }), sourceEventId: fact.event.id, linkedEventId: fact.sharedEvent?.id || null })
  })
  ipcMain.handle('companion:date:create', async (event, input = {}) => {
    requireChatSender(event)
    const title = String(input.title || '').trim().slice(0, 160)
    if (!title) throw new Error('约会需要主题')
    const reality = input.type === 'reality-assisted' ? resolveDateRealityPermission(await realityPermissions()) : { permission: 'denied' }
    const plan = createDatePlan({ ...input, id: `date-${randomBytes(10).toString('hex')}`, title, realityPermission: reality.permission })
    return sharedLifeStore.create('dates', plan)
  })
  ipcMain.handle('companion:date:transition', async (event, payload = {}) => {
    requireChatSender(event)
    const snapshot = await sharedLifeStore.snapshot()
    const current = snapshot.dates.find(item => item.id === String(payload.id || ''))
    if (!current) throw new Error('约会不存在或已删除')
    const allowedActions = new Set(['negotiate', 'plan', 'prepare', 'start', 'finish', 'complete', 'decline', 'reschedule', 'pause', 'resume', 'cancel', 'archive'])
    const type = String(payload.action?.type || '')
    if (!allowedActions.has(type)) throw new Error('不支持的约会操作')
    let transitionPlan = current
    let reality = null
    if (type === 'plan' && current.type === 'reality-assisted') {
      reality = resolveDateRealityPermission(await realityPermissions())
      transitionPlan = { ...current, realityPermission: reality.permission }
    }
    const result = reduceDatePlan(transitionPlan, { type, at: new Date(), scheduledAt: String(payload.action?.scheduledAt || '').slice(0, 120), feedback: String(payload.action?.feedback || '').slice(0, 1000) })
    if (reality?.capability) await consumeRealityAccess(reality.capability, '协助制定现实约会计划')
    let plan = await sharedLifeStore.update('dates', current.id, result.plan)
    if (result.relationshipEvent) {
      const recorded = await recordCompanionFact(result.relationshipEvent)
      if (recorded.sharedEvent) {
        plan = await sharedLifeStore.update('dates', current.id, { sourceEventId: recorded.event.id, linkedEventId: recorded.sharedEvent.id })

        const candidate = anniversaryCandidate({ id: recorded.sharedEvent.id, type: 'first-date', title: recorded.sharedEvent.title, occurredAt: recorded.sharedEvent.occurredAt }, { existingSourceEventIds: snapshot.anniversaries.map(item => item.sourceEventId) })
        if (candidate) await sharedLifeStore.create('anniversaries', candidate)
      }
    }
    return { plan, sharedEvent: result.sharedEvent }
  })
  ipcMain.handle('companion:shared-life:update', async (event, payload = {}) => {
    requireChatSender(event)
    const collection = String(payload.collection || '')
    if (!['gifts', 'schedules', 'openTopics'].includes(collection)) throw new Error('请使用专用流程修改这种共享记录')
    const changes = collection === 'gifts'
      ? { name: String(payload.changes?.name || '').trim().slice(0, 120), meaning: String(payload.changes?.meaning || '').trim().slice(0, 500), message: String(payload.changes?.message || '').trim().slice(0, 500) }
      : { title: String(payload.changes?.title || '').trim().slice(0, 160), note: String(payload.changes?.note || '').trim().slice(0, 500), scheduledAt: String(payload.changes?.scheduledAt || '').trim().slice(0, 120) }
    if (collection === 'gifts' && (!changes.name || !changes.meaning)) throw new Error('礼物需要名称和意义')
    if (collection !== 'gifts' && !changes.title) throw new Error('共享记录需要标题')
    return sharedLifeStore.update(collection, String(payload.id || ''), changes)
  })
  ipcMain.handle('companion:shared-life:remove', async (event, payload = {}) => {
    requireChatSender(event)
    const collection = String(payload.collection || '')
    const id = String(payload.id || '')
    const snapshot = await sharedLifeStore.snapshot()
    const target = snapshot[collection]?.find(item => item.id === id)
    const removed = await sharedLifeStore.remove(collection, id)
    if (removed && target) {
      const references = deletionReferences(collection, target)
      for (const sharedEventId of references.sharedEventIds) {
        if (!(collection === 'events' && sharedEventId === id)) await sharedLifeStore.remove('events', sharedEventId)
        await companionJournalStore.removeBySourceEvent(sharedEventId)
      }
      for (const coreEventId of references.coreEventIds) {
        await companionJournalStore.removeBySourceEvent(coreEventId)
        await companionCoreStore.forgetEvent(coreEventId)
      }
      const forgotten = new Set([...references.sharedEventIds, ...references.coreEventIds])
      await companionCoreStore.mutate(state => { state.proactive.recent = (state.proactive.recent || []).filter(item => !forgotten.has(item.sourceEventId)) })
    }
    return removed
  })
  ipcMain.handle('companion:journal:list', event => { requireChatSender(event); return companionJournalStore.list() })
  ipcMain.handle('companion:journal:listByType', (event, type) => { requireChatSender(event); return companionJournalStore.listByType(String(type || '')) })
  ipcMain.handle('companion:journal:trigger', async (event, payload = {}) => {
    requireChatSender(event)
    const type = String(payload.type || 'fragment')
    const trigger = { type, promptContext: '用户通过日记调试入口请求记录当前状态。', sourceRefs: [] }
    const state = await companionCoreStore.load()
    return companionJournalService.triggerJournalWrite(trigger, { companionState: state, now: new Date(), allowGeneration: false })
  })
  ipcMain.handle('companion:journal:remove', (event, id) => { requireChatSender(event); return companionJournalStore.remove(String(id || '')) })
  ipcMain.handle('companion:journal:enabled', (event, enabled) => { requireChatSender(event); return companionJournalStore.setEnabled(Boolean(enabled)) })
  ipcMain.handle('companion:worldbook:list', event => { requireChatSender(event); return worldbookStore.list() })
  ipcMain.handle('companion:worldbook:save', (event, value = {}) => { requireChatSender(event); return worldbookStore.save(value) })
  ipcMain.handle('companion:worldbook:remove', (event, id) => { requireChatSender(event); return worldbookStore.remove(String(id || '')) })
  ipcMain.handle('companion:worldbook:import', (event, value = {}) => { requireChatSender(event); return worldbookStore.importFromSillyTavern(value) })
  ipcMain.handle('companion:preset:list', event => { requireChatSender(event); return configPresetStore.list() })
  ipcMain.handle('companion:preset:save', (event, value = {}) => { requireChatSender(event); return configPresetStore.save(value) })
  ipcMain.handle('companion:preset:remove', (event, id) => { requireChatSender(event); return configPresetStore.remove(String(id || '')) })
  ipcMain.handle('companion:preset:activate', async (event, id) => {
    requireChatSender(event)
    const state = await companionCoreStore.load()
    const result = await configPresetStore.activate(String(id || ''), { relationship: state.relationship })
    await companionCoreStore.mutate(core => { core.expression = result.preferences.companion.expression })
    return result
  })
  ipcMain.handle('companion:life:get', event => { requireChatSender(event); return lifeSimulationStore.load() })
  ipcMain.handle('companion:reality-links:get', event => { requireChatSender(event); return realityPermissions() })
  ipcMain.handle('companion:reality-links:set', async (event, changes = {}) => {
    requireChatSender(event)
    const current = await realityPermissions()
    const next = normalizeRealityLinkPermissions({ ...current, ...changes })
    const preferences = await workspacePreferencesStore.patch({ companion: { realityLinks: next } })
    return preferences.companion.realityLinks
  })
  ipcMain.handle('companion:reality-links:decide', async (event, request = {}) => {
    requireChatSender(event)
    return decideRealityLink(await realityPermissions(), { capability: request.capability, appName: String(request.appName || '').slice(0, 120), available: request.available !== false })
  })
  ipcMain.handle('companion:memory:remember', async (_event, memory = {}) => {
    const content = String(memory.content || '').trim().slice(0, 4000)
    if (!content) throw new Error('Memory content is required')
    const mode = chatMode === 'rp' ? 'desktop-rp' : 'desktop-task'
    const hubRecord = await memoryHub?.remember({
      scope: mode, content,
      source: mode, sensitivity: 'private'
    })
    if (mode === 'desktop-task') await memoryStore.remember(memory)
    return hubRecord || { content, scope: mode }
  })
  ipcMain.handle('companion:memory:search', (_event, query) => memoryStore.search(query))
  ipcMain.handle('companion:proactive:preferences:get', async () => (await proactiveStore.load()).preferences)
  ipcMain.handle('companion:workspace-preferences:get', () => workspacePreferencesStore.load())
  ipcMain.handle('companion:workspace-preferences:set', async (_event, changes = {}) => {
    const preferences = await workspacePreferencesStore.patch(changes)
    if (changes?.companion?.expression) await companionCoreStore.mutate(state => { state.expression = preferences.companion.expression })
    return preferences
  })
  ipcMain.handle('companion:workspace-preferences:reset', async () => {
    const preferences = await workspacePreferencesStore.reset()
    await companionCoreStore.mutate(state => { state.expression = preferences.companion.expression })
    return preferences
  })
  ipcMain.handle('companion:sessions:list', (_event, options = {}) => chatSessionStore.list(options))
  ipcMain.handle('companion:sessions:create', (_event, input = {}) => chatSessionStore.create(input))
  ipcMain.handle('companion:sessions:rename', (_event, payload = {}) => chatSessionStore.rename(String(payload.id || ''), payload.title))
  ipcMain.handle('companion:sessions:update', (_event, payload = {}) => chatSessionStore.update(String(payload.id || ''), payload.changes || {}))
  ipcMain.handle('companion:sessions:remove', (_event, id) => chatSessionStore.remove(String(id || '')))
  ipcMain.handle('companion:sessions:export', (_event, id) => chatSessionStore.export(String(id || '')))
  ipcMain.handle('companion:proactive:preferences:set', (_event, preferences = {}) => proactiveStore.setPreferences(preferences).then(state => state.preferences))
  ipcMain.handle('companion:proactive:trigger-now', async () => {
    const now = new Date()
    const seed = { message: '主动和博士开启一段简短、自然、有关心但不打扰的对话。', fallbackMessage: '博士，稍微停一下。你现在还好吗？如果有想说的，我在听。' }
    const action = { type: 'manual.proactive', priority: 'normal', message: await createNaturalProactiveMessage(seed, now), generated: true }
    mainWindow?.webContents.send('companion:proactive', action)
    chatWindow?.webContents.send('companion:proactive', action)
    return { ok: true, action }
  })
  ipcMain.handle('companion:chat:toggle', () => toggleChatWindow())
  ipcMain.handle('companion:chat:close', () => { chatWindow?.hide(); return true })
  ipcMain.handle('companion:mini-chat:toggle', () => toggleMiniChatWindow())
  ipcMain.handle('companion:mini-chat:close', () => { miniWindow?.hide(); return true })
  ipcMain.handle('companion:mini-chat:collapse', (_event, payload = {}) => setMiniChatCollapsed(payload.collapsed))
  ipcMain.handle('companion:mini-chat:move', (_event, payload = {}) => moveMiniChatWindow(payload))
  ipcMain.handle('companion:mini-chat:open-full', (_event, transfer = {}) => openFullChatWindow(transfer))
  ipcMain.handle('companion:agent:status', async () => ({
    api: await agentClient.health().catch(() => false),
    profile,
    qqConfigured
  }))
  ipcMain.handle('companion:voice:route', async (_event, payload = {}) => {
    const preferences = await workspacePreferencesStore.load()
    return resolveVoiceRoute({ query: String(payload.text || '').slice(0, 8000), mode: chatMode, voiceRoute: preferences.routing.voiceRoute })
  })
  ipcMain.handle('companion:tools:preflight', async (_event, payload = {}) => {
    const request = inferUserToolRequest(String(payload.text || '').slice(0, 8000))
    if (!request) return { required: false }
    const preferences = await workspacePreferencesStore.load()
    return { required: true, request, decision: decideToolPermission(request, preferences.tools) }
  })
  ipcMain.handle('companion:voice:capabilities', () => ({
    ...voiceBackend.capabilities(),
    realtime: realtimeBroker.status()
  }))
  ipcMain.handle('companion:voice:realtime-session', (_event, payload = {}) => {
    const instructions = String(payload.instructions || CHARACTER_PROMPT).slice(0, 8000)
    const voicePreferences = workspacePreferencesStore.get().voice
    return realtimeBroker.createSession({ instructions, voicePreferences })
  })
  ipcMain.handle('companion:voice:transcribe', async (_event, payload = {}) => {
    const audio = Buffer.from(payload.audio || [])
    return voiceBackend.transcribe(audio, String(payload.mimeType || 'audio/webm'))
  })
  ipcMain.handle('companion:voice:synthesize', (_event, payload = {}) => {
    return voiceBackend.synthesize(String(payload.text || ''))
  })
  ipcMain.handle('companion:voice:stream-start', (event, payload = {}) => {
    if (!chatWindow || event.sender !== chatWindow.webContents) throw new Error('Streaming speech is restricted to the chat window')
    const id = String(payload.id || '').trim()
    const text = String(payload.text || '').trim().slice(0, 3000)
    if (!/^[a-f0-9-]{20,64}$/i.test(id) || !text) throw new Error('Invalid streaming speech request')
    activeSpeechStreams.get(id)?.cancel()
    const send = message => {
      if (!event.sender.isDestroyed()) event.sender.send('companion:voice:stream-event', { id, ...message })
    }
    const stream = voiceBackend.streamSynthesize(text, {
      onChunk: chunk => send({ type: 'chunk', audio: chunk }),
      onEvent: detail => send({ type: 'provider', detail })
    })
    activeSpeechStreams.set(id, { cancel: stream.cancel, senderId: event.sender.id })
    void stream.promise.then(meta => send({ type: 'done', meta })).catch(error => {
      if (error?.name === 'AbortError') send({ type: 'aborted' })
      else send({ type: 'error', message: String(error?.message || error).slice(0, 240) })
    }).finally(() => activeSpeechStreams.delete(id))
    return { id, engine: `minimax-${voiceBackend.minimax.realtimeModel}-websocket` }
  })
  ipcMain.handle('companion:voice:stream-cancel', (event, payload = {}) => {
    const id = String(payload.id || '')
    const stream = activeSpeechStreams.get(id)
    if (!stream || stream.senderId !== event.sender.id) return false
    stream.cancel()
    activeSpeechStreams.delete(id)
    return true
  })
  ipcMain.handle('companion:agent:stream', async (event, payload = {}) => {
    if (!chatWindow || event.sender !== chatWindow.webContents) throw new Error('Agent stream is restricted to the full chat window')
    const id = String(payload.id || '').trim()
    const text = String(payload.text || '').trim().slice(0, 8000)
    if (!/^[a-f0-9-]{20,64}$/i.test(id) || !text) throw new Error('Invalid Agent stream request')
    let terminalSent = false
    const send = (agentEvent, extra = {}) => {
      const terminal = ['response.completed', 'response.error'].includes(agentEvent?.type)
      if (terminal) terminalSent = true
      if (!event.sender.isDestroyed()) event.sender.send('companion:agent:stream-event', { id, event: agentEvent, done: terminal || Boolean(extra.done), ...extra })
    }
    try {
      const reply = await streamAgent(text, text, { voice: Boolean(payload.voice), onEvent: send })
      return { id, reply }
    } catch (error) {
      const aborted = error?.name === 'AbortError' || agentAbort?.signal.aborted
      if (!terminalSent) send({ type: 'response.error', error: aborted ? '请求已取消' : String(error?.message || error).slice(0, 320) }, { error: true })
      throw error
    }
  })
  ipcMain.handle('companion:agent:chat', async (_event, payload = {}) => {
    const text = String(payload.text || '').trim().slice(0, 8000)
    if (!text) throw new Error('消息不能为空')
    const directive = parseMemoryDirective(text, chatMode === 'rp' ? 'desktop-rp' : 'desktop-task')
    if (directive) {
      await learnExplicitMemory(text, chatMode)
      const labels = { shared: '共享核心', 'desktop-task': '桌宠任务私有', 'desktop-rp': '桌宠 RP 私有', 'astrbot-private': 'AstrBot 私有' }
      return `✅ 已写入${labels[directive.scope]}记忆。`
    }
    if (chatMode === 'rp' && rpBridge) {
      const systemContent = await memoryPrompt(text, 'rp')
      const result = await rpBridge.chat({
        messages: [
          { role: 'system', content: systemContent },
          ...conversationContext.messages('rp'),
          { role: 'user', content: text }
        ]
      })
      conversationContext.record('rp', text, result.reply)
      await learnExplicitMemory(text, 'rp')
      await recordCompletedInteraction({ mode: 'rp', voice: Boolean(payload.voice) })
      return result.reply
    }
    return runAgent(text, text, { voice: Boolean(payload.voice) })
  })
  ipcMain.handle('companion:agent:cancel', () => { agentAbort?.abort(); return true })
  ipcMain.handle('companion:chat:mode', (_event, payload = {}) => {
    const mode = String(payload.mode || 'task')
    if (mode !== 'task' && mode !== 'rp') return { mode: chatMode }
    chatMode = mode
    return { mode: chatMode, rpAvailable: Boolean(rpBridge) }
  })
  ipcMain.handle('companion:rp:status', async () => ({
    configured: Boolean(rpBridge),
    available: rpBridge ? await rpBridge.health().catch(() => false) : false,
    endpoint: rpBridge?.endpoint || null,
    mode: chatMode
  }))
  ipcMain.handle('companion:memory-hub:status', async () => ({
    configured: Boolean(memoryHub?.configured),
    available: memoryHub ? await memoryHub.health() : false
  }))
  ipcMain.handle('companion:timemap:list', async () => timemapStore.listEntries())
  ipcMain.handle('companion:timemap:add', (_event, entry) => timemapStore.addEntry(entry))
  ipcMain.handle('companion:timemap:remove', (_event, id) => timemapStore.removeEntry(id))
  ipcMain.handle('companion:lipsync:start', () => sendToPet('companion:lipsync:start'))
  ipcMain.handle('companion:lipsync:stop', () => sendToPet('companion:lipsync:stop'))
  ipcMain.handle('companion:lipsync:pulse', () => sendToPet('companion:lipsync:pulse'))
  ipcMain.handle('companion:expression:set', (_event, emotion) => sendToPet('companion:expression:set', emotion))
  ipcMain.handle('companion:pet-motion:set', (event, payload = {}) => {
    if (!chatWindow || event.sender !== chatWindow.webContents) return false
    const state = String(payload.state || '')
    if (!PET_MOTIONS.includes(state)) return false
    mainWindow?.webContents.send('companion:pet-motion', state)
    return true
  })
  ipcMain.handle('companion:voice:background-state:set', (event, payload = {}) => {
    if (!chatWindow || event.sender !== chatWindow.webContents) return false
    const state = { enabled: Boolean(payload.enabled), phase: String(payload.phase || 'idle').slice(0, 32) }
    mainWindow?.webContents.send('companion:voice:background-state', state)
    return state
  })
  ipcMain.handle('companion:pet-scale:set', (event, payload = {}) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return false
    const scale = normalizePetScale(payload.scale)
    const size = petWindowSizeForScale(scale)
    const old = mainWindow.getBounds()
    const display = screen.getDisplayNearestPoint({ x: old.x + old.width, y: old.y + old.height })
    const proposed = { x: old.x + old.width - size.width, y: old.y + old.height - size.height, width: size.width, height: size.height }
    const position = clampWindowPosition(proposed, display.workArea)
    mainWindow.setBounds({ ...position, width: Math.min(size.width, display.workArea.width), height: Math.min(size.height, display.workArea.height) })
    return { scale, bounds: mainWindow.getBounds() }
  })
  ipcMain.handle('companion:activity:status', async () => decideRealityLink(await realityPermissions(), { capability: 'activity' }).allowed ? rendererActivitySummary(activityTracker?.getStatus()) : rendererActivitySummary())
  ipcMain.handle('companion:activity:history', async () => decideRealityLink(await realityPermissions(), { capability: 'activity' }).allowed ? activityTracker?.getHistory().slice(-20).map(rendererActivitySummary) : [])
  ipcMain.handle('companion:vision:analyze', async (_event, payload = {}) => {
    const permissions = await realityPermissions()
    const decision = decideRealityLink(permissions, { capability: 'screen' })
    if (!decision.allowed) throw new Error('屏幕联动尚未授权')
    const now = Date.now()
    if (now - lastVisionAt < 10_000) throw new Error('截图分析过于频繁，请稍后再试')
    lastVisionAt = now
    const question = String(payload.question || '请详细分析当前屏幕：识别应用、主要文字、界面状态、潜在问题，并给出下一步建议。').trim().slice(0, 2000)
    const imageUrl = await capturePrimaryScreen()
    await consumeRealityAccess('screen', '用户请求屏幕分析')
    return runAgent([
      { type: 'text', text: question },
      { type: 'image_url', image_url: { url: imageUrl } }
    ], question)
  })
  ipcMain.handle('companion:live2d-core-url', () => configuredCoreUrl())
  ipcMain.handle('companion:configure-live2d-core', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择 Live2D Cubism Core',
      properties: ['openFile'],
      filters: [{ name: 'Cubism Core JavaScript', extensions: ['js'] }]
    })
    if (result.canceled || !result.filePaths[0]) return { ok: false, canceled: true }
    await mkdir(dirname(cubismCorePath()), { recursive: true })
    await copyFile(result.filePaths[0], cubismCorePath())
    return { ok: true, url: await configuredCoreUrl() }
  })
  ipcMain.handle('companion:import-live2d-model', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入 Live2D 模型',
      properties: ['openFile'],
      filters: [{ name: 'Cubism 3/4 Model', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePaths[0]) return { ok: false, canceled: true }
    const validation = await validateModel3(result.filePaths[0])
    if (!validation.valid) return { ok: false, errors: validation.errors }
    return { ok: true, modelUrl: pathToFileURL(validation.modelFile).href, modelFile: validation.modelFile }
  })
  ipcMain.handle('companion:bond-action', async (_event, action) => {
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const result = applyBondAction(await legacyBondStore.load(), action, date)
    await legacyBondStore.save(result.state)
    const eventType = action === 'touch' ? 'touch.accepted' : action === 'feed' ? 'care.received' : null
    if (!result.capped && eventType) await recordCompanionFact({ type: eventType, source: 'user', scope: 'daily', timestamp: now, metadata: { interaction: action } })
    result.state = await bondStore.load()
    await legacyBondStore.save(result.state)
    mainWindow?.webContents.send('companion:state-changed', result.state)
    return result
  })
  ipcMain.handle('companion:window-action', (_event, action) => {
    if (!mainWindow) return false
    if (action === 'hide') mainWindow.hide()
    if (action === 'show') mainWindow.show()
    if (action === 'toggle-click-through') {
      clickThrough = !clickThrough
      mainWindow.setIgnoreMouseEvents(clickThrough, { forward: true })
    }
    return true
  })
}

function createTray() {
  const image = nativeImage.createFromPath(join(root, 'assets', 'mascot.webp')).resize({ width: 32, height: 32 })
  tray = new Tray(image)
  tray.setToolTip(profile === 'default' ? 'Kaltsit Companion' : `Kaltsit Companion · ${profile}`)
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '显示凯尔希', click: () => mainWindow?.show() },
    { label: '便携对话', click: () => { void toggleMiniChatWindow() } },
    { label: '完整对话 / 通话', click: () => { void toggleChatWindow() } },
    { label: '隐藏', click: () => mainWindow?.hide() },
    { type: 'separator' },
    { label: '鼠标穿透', type: 'checkbox', click: item => {
      clickThrough = item.checked
      mainWindow?.setIgnoreMouseEvents(clickThrough, { forward: true })
    } },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() }
  ]))
  tray.on('double-click', () => mainWindow?.show())
}

async function createWindow() {
  const preload = join(root, 'src', 'preload', 'index.cjs')
  mainWindow = new BrowserWindow(createWindowOptions(preload))
  const area = screen.getPrimaryDisplay().workArea
  const pos = clampWindowPosition({ x: area.x + area.width - 380, y: area.y + area.height - 560, width: 360, height: 540 }, area)
  mainWindow.setPosition(pos.x, pos.y)
  mainWindow.setAlwaysOnTop(true, 'floating')
  await mainWindow.loadFile(join(root, 'src', 'renderer', 'index.html'))
  mainWindow.show()
    const workspaceScreenshot = process.env.COMPANION_SMOKE_WORKSPACE_SCREENSHOT
    if (workspaceScreenshot) {
      const target = await createChatWindow()
      const size = /^(\d{3,4})x(\d{3,4})$/.exec(process.env.COMPANION_SMOKE_WORKSPACE_SIZE || '')
      if (size) target.setSize(Math.max(720, Number(size[1])), Math.max(500, Number(size[2])))
      const view = ['companion', 'shared-space'].includes(process.env.COMPANION_SMOKE_WORKSPACE_VIEW) ? process.env.COMPANION_SMOKE_WORKSPACE_VIEW : 'companion'
      await target.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(`[data-workspace-view="${view}"]`)})?.click()`)
      await new Promise(resolve => setTimeout(resolve, 1200))
      await mkdir(dirname(workspaceScreenshot), { recursive: true })
      const image = await target.capturePage()
      await writeFile(workspaceScreenshot, image.toPNG())
      app.exit(0)
      return
    }
    const chatScreenshot = process.env.COMPANION_SMOKE_CHAT_SCREENSHOT
    if (chatScreenshot) {
      const target = await createChatWindow()
      const voiceReport = process.env.COMPANION_SMOKE_VOICE_REPORT
      if (voiceReport) {
        const renderer = await target.webContents.executeJavaScript("({ mediaRecorder: typeof MediaRecorder === 'function', audioContext: typeof AudioContext === 'function', getUserMedia: !!navigator.mediaDevices?.getUserMedia })")
        const backend = voiceBackend.capabilities()
        const tts = await voiceBackend.synthesize('语音系统测试')
        let streaming = null
        if (process.env.COMPANION_SMOKE_STREAM_TTS === '1') {
          streaming = await target.webContents.executeJavaScript(`new Promise(resolve => {
            const context = new AudioContext()
            const startedAt = performance.now()
            let firstAudioMs = null
            let bytes = 0
            let chunks = 0
            let nextStart = 0
            const sources = new Set()
            const finish = result => {
              const delay = Math.max(0, (nextStart - context.currentTime) * 1000 + 80)
              setTimeout(() => { context.close(); resolve({ ...result, firstAudioMs, bytes, chunks, playbackMs: Math.round(performance.now() - startedAt) }) }, delay)
            }
            const id = window.companion.startSpeechStream('博士，实时语音播放测试完成。', event => {
              if (event.type === 'chunk') {
                if (firstAudioMs === null) firstAudioMs = Math.round(performance.now() - startedAt)
                const input = event.audio
                bytes += input.byteLength
                chunks += 1
                const count = Math.floor(input.byteLength / 2)
                const view = new DataView(input.buffer, input.byteOffset, count * 2)
                const buffer = context.createBuffer(1, count, 24000)
                const channel = buffer.getChannelData(0)
                for (let i = 0; i < count; i += 1) channel[i] = view.getInt16(i * 2, true) / 32768
                const source = context.createBufferSource()
                source.buffer = buffer
                source.connect(context.destination)
                sources.add(source)
                source.onended = () => sources.delete(source)
                const at = Math.max(context.currentTime + 0.035, nextStart)
                nextStart = at + buffer.duration
                source.start(at)
              } else if (event.type === 'done') finish({ ok: true, engine: event.meta?.engine })
              else if (event.type === 'error') finish({ ok: false, error: event.message })
            })
            setTimeout(() => { window.companion.cancelSpeechStream(id); finish({ ok: false, error: 'timeout' }) }, 15000)
          })`)
        }
        await target.webContents.executeJavaScript("document.querySelector('#call').click()")
        await new Promise(resolve => setTimeout(resolve, 1800))
        const call = await target.webContents.executeJavaScript("({ state: document.querySelector('#call-state').textContent, detail: document.querySelector('#transcript').textContent })")
        const capabilities = { renderer, backend, tts, streaming, call }
        await mkdir(dirname(voiceReport), { recursive: true })
        await writeFile(voiceReport, JSON.stringify(capabilities, null, 2))
        if (process.env.COMPANION_SMOKE_VOICE_ONLY === '1') {
          await mkdir(dirname(chatScreenshot), { recursive: true })
          const image = await target.capturePage()
          await writeFile(chatScreenshot, image.toPNG())
          app.quit()
          return
        }
      }
      const smokeText = process.env.COMPANION_SMOKE_CHAT_TEXT || '请用一句话说明你现在可以做什么。'
      const memorySmoke = process.env.COMPANION_SMOKE_MEMORY_TEXT
      if (memorySmoke) {
        await target.webContents.executeJavaScript(`window.companion.remember({ content: ${JSON.stringify(memorySmoke)}, tags: ['e2e'], confidence: 1 })`)
      }
      const visionSmoke = process.env.COMPANION_SMOKE_VISION === '1'
      await target.webContents.executeJavaScript(`document.querySelector('#input').value = ${JSON.stringify(smokeText)}; ${visionSmoke ? "document.querySelector('#vision').click()" : "document.querySelector('#composer').requestSubmit()"}`)
      const started = Date.now()
      while (Date.now() - started < 120_000) {
        await new Promise(resolve => setTimeout(resolve, 500))
        const ready = await target.webContents.executeJavaScript("!document.querySelector('.message.pending') && document.querySelectorAll('.message.assistant').length > 1")
        if (ready) break
      }
      await mkdir(dirname(chatScreenshot), { recursive: true })
      const image = await target.capturePage()
      await writeFile(chatScreenshot, image.toPNG())
      app.quit()
      return
    }
    const screenshot = process.env.COMPANION_SMOKE_SCREENSHOT
    if (screenshot) {
      await new Promise(resolve => setTimeout(resolve, 800))
      const image = await mainWindow.capturePage()
      await writeFile(screenshot, image.toPNG())
      app.quit()
    }
  mainWindow.on('move', syncMiniChatWindow)
  mainWindow.on('resize', syncMiniChatWindow)
  mainWindow.on('closed', () => {
    if (miniWindow && !miniWindow.isDestroyed()) miniWindow.destroy()
    mainWindow = null
  })
}

app.whenReady().then(async () => {
  const userData = app.getPath('userData')
  const bondFile = join(userData, 'bond-state.json')
  const proactiveFile = join(userData, 'proactive-state.json')
  const timemapFile = join(userData, 'timemap.json')
  companionCoreStore = new CompanionCoreStore(userData, { direct: true })
  sharedLifeStore = new SharedLifeStore(userData, { direct: true })
  lifeSimulationStore = new LifeSimulationStore(userData, { direct: true })
  companionJournalStore = new CompanionJournalStore(userData, { direct: true })
  worldbookStore = new WorldbookStore(userData, { direct: true })
  companionJournalService = new CompanionJournalService({ store: companionJournalStore })
  legacyBondStore = new BondStore(bondFile)
  const legacyProactiveStore = new ProactiveStore(proactiveFile)
  const legacyTimemapStore = new TimemapStore(timemapFile)
  await migrateCompanionCore({ companionStore: companionCoreStore, bondStore: legacyBondStore, timemapStore: legacyTimemapStore, proactiveStore: legacyProactiveStore })
  bondStore = new BondStore(bondFile, { companionStore: companionCoreStore })
  memoryStore = new MemoryStore(join(app.getPath('userData'), 'memory.json'))
  proactiveStore = new ProactiveStore(proactiveFile, { companionStore: companionCoreStore })
  timemapStore = new TimemapStore(timemapFile, { companionStore: companionCoreStore })
  workspacePreferencesStore = new WorkspacePreferencesStore(join(app.getPath('userData'), 'workspace-preferences.json'))
  configPresetStore = new ConfigPresetStore(userData, { direct: true, workspacePreferencesStore })
  const initialWorkspacePreferences = await workspacePreferencesStore.load()
  await companionCoreStore.mutate(state => { state.expression = initialWorkspacePreferences.companion.expression })
  chatSessionStore = new ChatSessionStore(join(app.getPath('userData'), 'chat-sessions.json'))
  const hermesEnv = await loadHermesEnv()
  memoryHub = new MemoryHubClient({
    endpoint: hermesEnv.COMPANION_MEMORY_HUB_ENDPOINT || process.env.COMPANION_MEMORY_HUB_ENDPOINT || '',
    token: hermesEnv.COMPANION_MEMORY_HUB_TOKEN || process.env.COMPANION_MEMORY_HUB_TOKEN || '',
    subjectId: hermesEnv.COMPANION_MEMORY_SUBJECT || process.env.COMPANION_MEMORY_SUBJECT || 'gxy',
    personaId: hermesEnv.COMPANION_MEMORY_PERSONA || process.env.COMPANION_MEMORY_PERSONA || 'kaltsit'
  })
  const voiceRoot = app.isPackaged ? join(process.resourcesPath, 'app.asar.unpacked') : root
  voiceBackend = new VoiceBackend({
    userData: app.getPath('userData'),
    root: voiceRoot,
    localAppData: process.env.LOCALAPPDATA || app.getPath('appData'),
    env: { ...process.env, ...hermesEnv }
  })
  void voiceBackend.warmup().catch(error => console.error('Voice warmup failed:', error.message))
  void voiceBackend.synthesize('嗯。').catch(error => console.error('Voice cue warmup failed:', error.message))
  realtimeBroker = new RealtimeSessionBroker({
    pool: new CredentialPool(realtimeCredentialsFromEnv({ ...process.env, ...hermesEnv })),
    model: hermesEnv.OPENAI_REALTIME_MODEL || process.env.OPENAI_REALTIME_MODEL || 'gpt-realtime-2.1-mini'
  })
  agentClient = await createAgentClient(hermesEnv)
  companionJournalService = new CompanionJournalService({
    store: companionJournalStore,
    generate: prompt => agentClient.chat([
      { role: 'system', content: '你只负责把结构化片段写成简短、主观且明确标注来源的凯尔希日记。不得编造现实行动、外部结果或用户未提供的事实。' },
      { role: 'user', content: String(prompt || '').slice(0, 2000) }
    ], { sessionKey: `kaltsit-companion-journal:${profile}` })
  })
  localVoiceClient = new OllamaVoiceClient({
    endpoint: hermesEnv.COMPANION_LOCAL_VOICE_ENDPOINT || process.env.COMPANION_LOCAL_VOICE_ENDPOINT || 'http://127.0.0.1:11434',
    model: hermesEnv.COMPANION_LOCAL_VOICE_MODEL || process.env.COMPANION_LOCAL_VOICE_MODEL || 'gemma4-e4b-uncensored:latest'
  })
  const rpEndpoint = hermesEnv.COMPANION_RP_ENDPOINT || process.env.COMPANION_RP_ENDPOINT || ''
  const rpAdultConfirmed = Boolean(hermesEnv.COMPANION_RP_ADULT_CONFIRMED || process.env.COMPANION_RP_ADULT_CONFIRMED)
  if (rpEndpoint) {
    rpBridge = new RPBridgeClient({ endpoint: rpEndpoint, adultConfirmed: rpAdultConfirmed })
  }
  await startBridge()
  installIpc()
  createTray()
  await createWindow()
  const workspaceSmoke = Boolean(process.env.COMPANION_SMOKE_WORKSPACE_SCREENSHOT)
  if (!workspaceSmoke && !process.env.COMPANION_SMOKE_SCREENSHOT && !process.env.COMPANION_SMOKE_CHAT_SCREENSHOT) {
    await createMiniChatWindow({ collapsed: true })
  }
  activityTracker = new ActivityTracker({ root: voiceRoot })
  activityTracker.start(async activity => {
    if (!decideRealityLink(await realityPermissions(), { capability: 'activity', appName: activity.label }).allowed) return
    await consumeRealityAccess('activity', '更新粗粒度活动状态')
    const summary = rendererActivitySummary(activity)
    mainWindow?.webContents.send('companion:activity', summary)
    chatWindow?.webContents.send('companion:activity', summary)
  })
  await advanceLifeSimulation({ offline: true })
  startProactiveScheduler()
  startHeartbeat()
  await emitStartupReunion()
}).catch(error => {
  console.error('Fatal startup error:', error)
  app.quit()
})

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
})

app.on('window-all-closed', () => {})
app.on('before-quit', () => {
  void companionCoreStore?.mutate(state => { state.proactive.lastClosedAt = Date.now() })
  if (proactiveTimer) clearInterval(proactiveTimer)
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  activityTracker?.stop()
  for (const stream of activeSpeechStreams.values()) stream.cancel()
  activeSpeechStreams.clear()
  voiceBackend?.dispose()
  agentAbort?.abort()
  tray?.destroy()
  void bridgeServer?.stop()
  if (bridgeDescriptor) void unlink(bridgeDescriptor).catch(() => {})
})

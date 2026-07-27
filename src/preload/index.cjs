const { contextBridge, ipcRenderer } = require('electron')

function createRequestId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  const random = () => Math.floor(Math.random() * 0x1_0000_0000).toString(16).padStart(8, '0')
  return `${Date.now().toString(16)}-${random()}-${random()}`
}

const speechStreamCallbacks = new Map()
const agentStreamCallbacks = new Map()
ipcRenderer.on('companion:agent:stream-event', (_event, payload = {}) => {
  const id = String(payload.id || '')
  const callback = agentStreamCallbacks.get(id)
  if (!callback) return
  const event = payload.event && typeof payload.event === 'object' ? payload.event : null
  if (event) callback(event)
  if (payload.done || payload.error) agentStreamCallbacks.delete(id)
})
ipcRenderer.on('companion:voice:stream-event', (_event, payload = {}) => {
  const id = String(payload.id || '')
  const callback = speechStreamCallbacks.get(id)
  if (!callback) return
  const type = String(payload.type || '')
  const safe = { id, type }
  if (type === 'chunk') safe.audio = new Uint8Array(payload.audio || [])
  else if (type === 'error') safe.message = String(payload.message || '').slice(0, 240)
  else if (type === 'done') safe.meta = payload.meta
  else if (type === 'provider') safe.detail = payload.detail
  callback(safe)
  if (['done', 'error', 'aborted'].includes(type)) speechStreamCallbacks.delete(id)
})

contextBridge.exposeInMainWorld('companion', Object.freeze({
  getSmokeAction: () => ipcRenderer.invoke('companion:smoke-action'),
  getAssetUrl: name => ipcRenderer.invoke('companion:asset-url', name),
  getState: () => ipcRenderer.invoke('companion:state:get'),
  getCompanionCore: options => ipcRenderer.invoke('companion:core:get', { scope: options?.scope, detailed: Boolean(options?.detailed) }),
  getExtensions: () => ipcRenderer.invoke('companion:extensions:snapshot'),
  applyTouch: input => ipcRenderer.invoke('companion:touch:apply', { zone: String(input?.zone || 'body').slice(0, 40), scope: input?.scope === 'rp-private' ? 'rp-private' : 'daily' }),
  getSharedLife: () => ipcRenderer.invoke('companion:shared-life:snapshot'),
  createSharedLife: (collection, input) => ipcRenderer.invoke('companion:shared-life:create', { collection: String(collection || '').slice(0, 40), input: { title: String(input?.title || '').slice(0, 160), note: String(input?.note || '').slice(0, 500), scheduledAt: String(input?.scheduledAt || '').slice(0, 120) } }),
  createGift: input => ipcRenderer.invoke('companion:gift:create', { name: String(input?.name || '').slice(0, 120), meaning: String(input?.meaning || '').slice(0, 500), message: String(input?.message || '').slice(0, 500) }),
  createDate: input => ipcRenderer.invoke('companion:date:create', { title: String(input?.title || '').slice(0, 160), type: String(input?.type || '').slice(0, 40), realityPermission: String(input?.realityPermission || '').slice(0, 20) }),
  transitionDate: (id, action) => ipcRenderer.invoke('companion:date:transition', { id: String(id || '').slice(0, 120), action: { type: String(action?.type || '').slice(0, 40), scheduledAt: String(action?.scheduledAt || '').slice(0, 120), feedback: String(action?.feedback || '').slice(0, 1000) } }),
  updateSharedLife: (collection, id, changes) => ipcRenderer.invoke('companion:shared-life:update', { collection: String(collection || '').slice(0, 40), id: String(id || '').slice(0, 120), changes }),
  removeSharedLife: (collection, id) => ipcRenderer.invoke('companion:shared-life:remove', { collection: String(collection || '').slice(0, 40), id: String(id || '').slice(0, 120) }),
  listJournal: () => ipcRenderer.invoke('companion:journal:list'),
  listJournalByType: type => ipcRenderer.invoke('companion:journal:listByType', String(type || '').slice(0, 40)),
  triggerJournal: type => ipcRenderer.invoke('companion:journal:trigger', { type: String(type || '').slice(0, 40) }),
  removeJournal: id => ipcRenderer.invoke('companion:journal:remove', String(id || '').slice(0, 120)),
  setJournalEnabled: enabled => ipcRenderer.invoke('companion:journal:enabled', Boolean(enabled)),
  listWorldbooks: () => ipcRenderer.invoke('companion:worldbook:list'),
  saveWorldbook: worldbook => ipcRenderer.invoke('companion:worldbook:save', worldbook),
  removeWorldbook: id => ipcRenderer.invoke('companion:worldbook:remove', String(id || '').slice(0, 100)),
  importWorldbook: value => ipcRenderer.invoke('companion:worldbook:import', value),
  listPresets: () => ipcRenderer.invoke('companion:preset:list'),
  savePreset: preset => ipcRenderer.invoke('companion:preset:save', preset),
  removePreset: id => ipcRenderer.invoke('companion:preset:remove', String(id || '').slice(0, 100)),
  activatePreset: id => ipcRenderer.invoke('companion:preset:activate', String(id || '').slice(0, 100)),
  getLifeSimulation: () => ipcRenderer.invoke('companion:life:get'),
  getRealityLinks: () => ipcRenderer.invoke('companion:reality-links:get'),
  setRealityLinks: changes => ipcRenderer.invoke('companion:reality-links:set', changes),
  remember: memory => ipcRenderer.invoke('companion:memory:remember', memory),
  searchMemory: query => ipcRenderer.invoke('companion:memory:search', query),
  toggleChat: () => ipcRenderer.invoke('companion:chat:toggle'),
  closeChat: () => ipcRenderer.invoke('companion:chat:close'),
  toggleMiniChat: () => ipcRenderer.invoke('companion:mini-chat:toggle'),
  closeMiniChat: () => ipcRenderer.invoke('companion:mini-chat:close'),
  setMiniChatCollapsed: collapsed => ipcRenderer.invoke('companion:mini-chat:collapse', { collapsed: Boolean(collapsed) }),
  moveMiniChat: position => ipcRenderer.invoke('companion:mini-chat:move', { x: Number(position?.x), y: Number(position?.y) }),
  onMiniChatCollapsed: callback => ipcRenderer.on('companion:mini-chat:collapsed', (_event, collapsed) => callback(Boolean(collapsed))),
  onFullChatTransfer: callback => { const listener = (_event, payload) => callback(payload); ipcRenderer.on('companion:full-chat:transfer', listener); return () => ipcRenderer.removeListener('companion:full-chat:transfer', listener) },
  openFullChat: transfer => ipcRenderer.invoke('companion:mini-chat:open-full', transfer),
  getAgentStatus: () => ipcRenderer.invoke('companion:agent:status'),
  getVoiceCapabilities: () => ipcRenderer.invoke('companion:voice:capabilities'),
  resolveVoiceRoute: text => ipcRenderer.invoke('companion:voice:route', { text: String(text || '').slice(0, 8000) }),
  getToolPreflight: text => ipcRenderer.invoke('companion:tools:preflight', { text: String(text || '').slice(0, 8000) }),
  createRealtimeSession: instructions => ipcRenderer.invoke('companion:voice:realtime-session', { instructions }),
  transcribeAudio: (audio, mimeType) => ipcRenderer.invoke('companion:voice:transcribe', { audio, mimeType }),
  synthesizeSpeech: text => ipcRenderer.invoke('companion:voice:synthesize', { text }),
  startSpeechStream: (text, callback) => {
    const id = createRequestId()
    speechStreamCallbacks.set(id, callback)
    void ipcRenderer.invoke('companion:voice:stream-start', { id, text }).catch(error => {
      const active = speechStreamCallbacks.get(id)
      if (active) active({ id, type: 'error', message: String(error?.message || error).slice(0, 240) })
      speechStreamCallbacks.delete(id)
    })
    return id
  },
  cancelSpeechStream: id => {
    speechStreamCallbacks.delete(String(id || ''))
    return ipcRenderer.invoke('companion:voice:stream-cancel', { id: String(id || '') })
  },
  sendChat: (text, options = {}) => ipcRenderer.invoke('companion:agent:chat', { text, voice: Boolean(options.voice) }),
  startAgentStream: (text, options = {}, callback) => {
    const id = createRequestId()
    agentStreamCallbacks.set(id, callback)
    void ipcRenderer.invoke('companion:agent:stream', { id, text, voice: Boolean(options.voice) }).catch(error => {
      const active = agentStreamCallbacks.get(id)
      if (active) active({ type: 'response.error', error: String(error?.message || error).slice(0, 320) })
      agentStreamCallbacks.delete(id)
    })
    return id
  },
  cancelAgent: () => ipcRenderer.invoke('companion:agent:cancel'),
  setChatMode: mode => ipcRenderer.invoke('companion:chat:mode', { mode }),
  getRpStatus: () => ipcRenderer.invoke('companion:rp:status'),
  getMemoryHubStatus: () => ipcRenderer.invoke('companion:memory-hub:status'),
  getProactivePreferences: () => ipcRenderer.invoke('companion:proactive:preferences:get'),
  setProactivePreferences: preferences => ipcRenderer.invoke('companion:proactive:preferences:set', preferences),
  triggerProactiveNow: () => ipcRenderer.invoke('companion:proactive:trigger-now'),
  getWorkspacePreferences: () => ipcRenderer.invoke('companion:workspace-preferences:get'),
  setWorkspacePreferences: preferences => ipcRenderer.invoke('companion:workspace-preferences:set', preferences),
  resetWorkspacePreferences: () => ipcRenderer.invoke('companion:workspace-preferences:reset'),
  listSessions: options => ipcRenderer.invoke('companion:sessions:list', options),
  createSession: input => ipcRenderer.invoke('companion:sessions:create', input),
  renameSession: (id, title) => ipcRenderer.invoke('companion:sessions:rename', { id, title }),
  updateSession: (id, changes) => ipcRenderer.invoke('companion:sessions:update', { id, changes }),
  removeSession: id => ipcRenderer.invoke('companion:sessions:remove', id),
  exportSession: id => ipcRenderer.invoke('companion:sessions:export', id),
  listTimemap: () => ipcRenderer.invoke('companion:timemap:list'),
  addTimemap: entry => ipcRenderer.invoke('companion:timemap:add', entry),
  removeTimemap: id => ipcRenderer.invoke('companion:timemap:remove', id),
  startLipSync: () => ipcRenderer.invoke('companion:lipsync:start'),
  stopLipSync: () => ipcRenderer.invoke('companion:lipsync:stop'),
  pulseLipSync: () => ipcRenderer.invoke('companion:lipsync:pulse'),
  setExpression: emotion => ipcRenderer.invoke('companion:expression:set', emotion),
  setPetMotion: state => ipcRenderer.invoke('companion:pet-motion:set', { state: String(state || '') }),
  setBackgroundVoiceState: state => ipcRenderer.invoke('companion:voice:background-state:set', state),
  setPetScale: scale => ipcRenderer.invoke('companion:pet-scale:set', { scale: Number(scale) }),
  onPetMotion: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:pet-motion',l); return ()=>ipcRenderer.removeListener('companion:pet-motion',l) },
  onBackgroundVoiceState: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:voice:background-state',l); return ()=>ipcRenderer.removeListener('companion:voice:background-state',l) },
  onLipSyncStart: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:lipsync:start',l); return ()=>ipcRenderer.removeListener('companion:lipsync:start',l) },
  onLipSyncStop: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:lipsync:stop',l); return ()=>ipcRenderer.removeListener('companion:lipsync:stop',l) },
  onLipSyncPulse: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:lipsync:pulse',l); return ()=>ipcRenderer.removeListener('companion:lipsync:pulse',l) },
  onExpressionSet: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:expression:set',l); return ()=>ipcRenderer.removeListener('companion:expression:set',l) },
  getActivityStatus: () => ipcRenderer.invoke('companion:activity:status'),
  getActivityHistory: () => ipcRenderer.invoke('companion:activity:history'),
  onActivity: cb => { const l=(_,d)=>cb(d); ipcRenderer.on('companion:activity',l); return ()=>ipcRenderer.removeListener('companion:activity',l) },
  analyzeScreen: question => ipcRenderer.invoke('companion:vision:analyze', { question }),
  applyBondAction: action => ipcRenderer.invoke('companion:bond-action', action),
  getLive2DCoreUrl: () => ipcRenderer.invoke('companion:live2d-core-url'),
  configureLive2DCore: () => ipcRenderer.invoke('companion:configure-live2d-core'),
  importLive2DModel: () => ipcRenderer.invoke('companion:import-live2d-model'),
  windowAction: action => ipcRenderer.invoke('companion:window-action', action),
  onHermesEvent: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('companion:hermes-event', listener)
    return () => ipcRenderer.removeListener('companion:hermes-event', listener)
  },
  onStateChanged: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('companion:state-changed', listener)
    return () => ipcRenderer.removeListener('companion:state-changed', listener)
  },
  onProactive: callback => {
    const listener = (_event, action) => callback(action)
    ipcRenderer.on('companion:proactive', listener)
    return () => ipcRenderer.removeListener('companion:proactive', listener)
  }
}))

import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { normalizeCompanionEvent } from '../core/companion-event.js'
import { normalizeRelationshipState, relationshipStateView } from '../core/relationship-state.js'
import { applyRelationshipEvent } from '../core/relationship-engine.js'
import { normalizeEmotionState } from '../core/emotion-state.js'
import { applyEmotionEvent, decayEmotion, emotionPresentationSummary } from '../core/emotion-engine.js'
import { normalizeCompanionExpressionProfile } from '../core/companion-expression-profile.js'

const DEFAULT_EXPRESSION = Object.freeze({
  independence: 55, closeness: 50, initiative: 45, possessivenessExpression: 25,
  dailyAttachmentExpression: 45, physicalIntimacyExpression: 35, emotionalCareExpression: 60,
  crossMode: 'isolated', fluctuationMode: 'gentle-fluctuation', detailedView: false
})

export function defaultCompanionCoreState() {
  return {
    version: 1,
    relationship: normalizeRelationshipState(),
    emotion: normalizeEmotionState(),
    expression: { ...DEFAULT_EXPRESSION },
    life: { activity: 'reading', energy: 75, updatedAt: null, roomLocation: null, activityPose: null, ambientState: null },
    proactive: { lastProactiveAt: 0, promptDay: '', dailyCount: 0, activityHours: Array(24).fill(0), recent: [] },
    migration: { completedAt: null, sourceBackups: [] },
    milestones: { unlocked: [], recent: [], updatedAt: null },
    extensions: { touchCounts: {}, randomEvents: [], dreams: [], jealousy: null, idleBehavior: null },
    events: []
  }
}

function normalizeState(input = {}, maxEvents = 200) {
  const base = defaultCompanionCoreState()
  const events = Array.isArray(input.events)
    ? input.events.map(record => {
        try {
          const event = normalizeCompanionEvent(record.event || record)
          return { event, change: record.change && typeof record.change === 'object' ? structuredClone(record.change) : {}, appliedAt: String(record.appliedAt || event.timestamp) }
        } catch { return null }
      }).filter(Boolean).slice(-maxEvents)
    : []
  const activityHours = Array.from({ length: 24 }, (_, index) => Math.max(0, Number(input?.proactive?.activityHours?.[index]) || 0))
  return {
    version: 1,
    relationship: normalizeRelationshipState(input.relationship),
    emotion: normalizeEmotionState(input.emotion),
    expression: normalizeCompanionExpressionProfile({ ...base.expression, ...(input.expression && typeof input.expression === 'object' ? input.expression : {}) }),
    life: { ...base.life, ...(input.life && typeof input.life === 'object' ? input.life : {}) },
    proactive: { ...base.proactive, ...(input.proactive && typeof input.proactive === 'object' ? input.proactive : {}), activityHours },
    migration: { ...base.migration, ...(input.migration && typeof input.migration === 'object' ? input.migration : {}) },
    milestones: { ...base.milestones, ...(input.milestones && typeof input.milestones === 'object' ? input.milestones : {}), unlocked: [...new Set(input.milestones?.unlocked || [])].slice(-500), recent: Array.isArray(input.milestones?.recent) ? input.milestones.recent.slice(-20) : [] },
    extensions: { ...base.extensions, ...(input.extensions && typeof input.extensions === 'object' ? input.extensions : {}) },
    events
  }
}

export class CompanionCoreStore {
  constructor(root, { profile = 'default', direct = false, maxEvents = 200, now = Date.now } = {}) {
    this.root = root
    this.profile = String(profile || 'default').replace(/[^a-zA-Z0-9._-]/g, '_')
    this.maxEvents = Math.max(1, Math.min(2000, Number(maxEvents) || 200))
    this.now = now
    this.directory = direct ? root : join(root, 'profiles', this.profile)
    this.file = join(this.directory, 'companion-core.json')
    this.queue = Promise.resolve()
  }

  async load() {
    try {
      return normalizeState(JSON.parse(await readFile(this.file, 'utf8')), this.maxEvents)
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        await mkdir(this.directory, { recursive: true })
        await rename(this.file, `${this.file}.corrupt-${this.now()}`).catch(() => {})
      }
      return defaultCompanionCoreState()
    }
  }

  async _save(state) {
    const normalized = normalizeState(state, this.maxEvents)
    await mkdir(this.directory, { recursive: true })
    const temporary = `${this.file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
    try {
      await writeFile(temporary, `${JSON.stringify(normalized, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, this.file)
    } finally {
      await unlink(temporary).catch(() => {})
    }
    return normalized
  }

  mutate(fn) {
    const operation = this.queue.catch(() => {}).then(async () => {
      const state = await this.load()
      const result = await fn(state)
      return this._save(result || state)
    })
    this.queue = operation
    return operation
  }

  replace(state) {
    return this.mutate(() => state)
  }

  applyEvent(inputEvent, preferences = {}) {
    const event = normalizeCompanionEvent(inputEvent)
    let outcome
    return this.mutate(state => {
      if (state.events.some(record => record.event.id === event.id)) {
        outcome = { duplicate: true, state: normalizeState(state, this.maxEvents), eventId: event.id, stageChange: null }
        return state
      }
      const previousStage = state.relationship.stage
      const relationship = applyRelationshipEvent(state.relationship, event, { fluctuationMode: state.expression.fluctuationMode, ...preferences })
      const emotion = applyEmotionEvent(state.emotion, event)
      state.relationship = relationship.state
      state.emotion = emotion.state
      const change = { relationship: relationship.change, emotion: emotion.change }
      state.events.push({ event, change, appliedAt: event.timestamp })
      state.events = state.events.slice(-this.maxEvents)
      outcome = { duplicate: false, accepted: true, eventId: event.id, change, stageChange: previousStage !== relationship.state.stage ? { from: previousStage, to: relationship.state.stage } : null }
      return state
    }).then(state => ({ ...outcome, state }))
  }

  forgetEvent(id) {
    const eventId = String(id || '')
    return this.mutate(state => { state.events = state.events.filter(record => record.event.id !== eventId) })
  }

  async visibleState({ scope = 'daily', detailed = false, now = new Date() } = {}) {
    const state = await this.load()
    const emotion = decayEmotion(state.emotion, now)
    return structuredClone({
      version: state.version,
      relationship: relationshipStateView(state.relationship, { scope, crossMode: state.expression.crossMode, detailed }),
      emotion: { ...emotionPresentationSummary(emotion), ...(detailed ? { valence: emotion.valence, arousal: emotion.arousal, security: emotion.security, fatigue: emotion.fatigue } : {}) },
      expression: detailed ? state.expression : undefined,
      life: state.life,
      sources: detailed ? state.events.slice(-12).map(record => ({ type: record.event.type, at: record.appliedAt, change: record.change })) : undefined
    })
  }
}

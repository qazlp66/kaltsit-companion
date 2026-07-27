import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { normalizeProactivePreferences } from '../core/proactive-preferences.js'

function localDay(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function defaults() {
  return { version: 2, lastProactiveAt: 0, promptDay: '', dailyCount: 0, activityHours: Array(24).fill(0), preferences: normalizeProactivePreferences() }
}

function normalize(value) {
  const state = defaults()
  if (!value || typeof value !== 'object') return state
  state.lastProactiveAt = Math.max(0, Number(value.lastProactiveAt) || 0)
  state.promptDay = typeof value.promptDay === 'string' ? value.promptDay : ''
  state.dailyCount = Math.max(0, Math.min(20, Number(value.dailyCount) || 0))
  if (Array.isArray(value.activityHours)) {
    state.activityHours = Array.from({ length: 24 }, (_, index) => Math.max(0, Math.min(1000, Number(value.activityHours[index]) || 0)))
  }
  state.preferences = normalizeProactivePreferences(value.preferences)
  return state
}

export class ProactiveStore {
  constructor(file, { companionStore = null } = {}) {
    this.file = file
    this.companionStore = companionStore
    this.queue = Promise.resolve()
  }

  async load() {
    let state
    try { state = normalize(JSON.parse(await readFile(this.file, 'utf8'))) } catch { state = defaults() }
    if (!this.companionStore) return state
    const core = await this.companionStore.load()
    state.lastProactiveAt = core.proactive.lastProactiveAt
    state.promptDay = core.proactive.promptDay
    state.dailyCount = core.proactive.dailyCount
    state.activityHours = [...core.proactive.activityHours]
    return state
  }

  async save(state) {
    await mkdir(dirname(this.file), { recursive: true })
    const temp = `${this.file}.${process.pid}.tmp`
    const normalized = normalize(state)
    await writeFile(temp, JSON.stringify(normalized, null, 2), 'utf8')
    await rename(temp, this.file)
    if (this.companionStore) {
      await this.companionStore.mutate(core => {
        core.proactive.lastProactiveAt = normalized.lastProactiveAt
        core.proactive.promptDay = normalized.promptDay
        core.proactive.dailyCount = normalized.dailyCount
        core.proactive.activityHours = [...normalized.activityHours]
      })
    }
    return normalized
  }

  recordActivity(date = new Date()) {
    this.queue = this.queue.then(async () => {
      const state = await this.load()
      state.activityHours[date.getHours()] += 1
      return this.save(state)
    })
    return this.queue
  }

  recordPrompt(date = new Date()) {
    this.queue = this.queue.then(async () => {
      const state = await this.load()
      const day = localDay(date)
      if (state.promptDay !== day) {
        state.promptDay = day
        state.dailyCount = 0
      }
      state.dailyCount += 1
      state.lastProactiveAt = date.getTime()
      return this.save(state)
    })
    return this.queue
  }

  async setPreferences(preferences = {}) {
    const state = await this.load()
    state.preferences = normalizeProactivePreferences({ ...state.preferences, ...preferences })
    return this.save(state)
  }
}

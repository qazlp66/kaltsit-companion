import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

function localDay(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function defaults() {
  return {
    version: 2,
    entries: [],
    lastFiredEntryId: null,
    lastFiredAt: 0,
    promptDay: '',
    dailyCount: 0,
    activityHours: Array(24).fill(0),
    mood: 70,
    energy: 80
  }
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id || '').trim()
  if (!id) return null
  const entry = {
    id,
    title: String(raw.title || id).slice(0, 200),
    type: String(raw.type || 'once').trim(),
    time: String(raw.time || '').trim(),
    message: String(raw.message || '').slice(0, 1000),
    enabled: raw.enabled !== false,
    lastFiredDay: ''
  }
  if (!['once', 'daily'].includes(entry.type)) entry.type = 'once'
  return entry
}

function normalize(value) {
  const state = defaults()
  if (!value || typeof value !== 'object') return state
  state.lastFiredEntryId = value.lastFiredEntryId || null
  state.lastFiredAt = Math.max(0, Number(value.lastFiredAt) || 0)
  state.promptDay = typeof value.promptDay === 'string' ? value.promptDay : ''
  state.dailyCount = Math.max(0, Math.min(20, Number(value.dailyCount) || 0))
  state.mood = Math.max(0, Math.min(100, Number(value.mood) || 70))
  state.energy = Math.max(0, Math.min(100, Number(value.energy) || 80))
  if (Array.isArray(value.activityHours)) {
    state.activityHours = Array.from({ length: 24 }, (_, index) => Math.max(0, Math.min(1000, Number(value.activityHours[index]) || 0)))
  }
  if (Array.isArray(value.entries)) {
    state.entries = value.entries.map(normalizeEntry).filter(Boolean)
  }
  return state
}

export class TimemapStore {
  constructor(file) {
    this.file = file
    this.queue = Promise.resolve()
  }

  async load() {
    try { return normalize(JSON.parse(await readFile(this.file, 'utf8'))) } catch { return defaults() }
  }

  async save(state) {
    await mkdir(dirname(this.file), { recursive: true })
    const temp = `${this.file}.${process.pid}.tmp`
    await writeFile(temp, JSON.stringify(normalize(state), null, 2), 'utf8')
    await rename(temp, this.file)
    return normalize(state)
  }

  async addEntry(entry) {
    return this._mutate(state => {
      const normalized = normalizeEntry(entry)
      if (!normalized) return
      const existing = state.entries.findIndex(item => item.id === normalized.id)
      if (existing >= 0) state.entries[existing] = normalized
      else state.entries.push(normalized)
    })
  }

  async removeEntry(id) {
    return this._mutate(state => {
      state.entries = state.entries.filter(item => item.id !== id)
    })
  }

  async listEntries() {
    return (await this.load()).entries
  }

  async recordActivity(date = new Date()) {
    return this._mutate(state => {
      state.activityHours[date.getHours()] += 1
      state.energy = Math.max(0, state.energy - 0.3)
    })
  }

  async recordPrompt(date = new Date()) {
    return this._mutate(state => {
      const day = localDay(date)
      if (state.promptDay !== day) {
        state.promptDay = day
        state.dailyCount = 0
      }
      state.dailyCount += 1
      state.lastFiredAt = date.getTime()
    })
  }

  async recordInteraction(kind = 'chat') {
    return this._mutate(state => {
      if (kind === 'chat' || kind === 'voice') {
        state.mood = Math.min(100, state.mood + 1.5)
        state.energy = Math.max(0, state.energy - 1)
      } else if (kind === 'touch') {
        state.mood = Math.min(100, state.mood + 3)
      } else if (kind === 'task') {
        state.mood = Math.min(100, state.mood + 2)
        state.energy = Math.max(0, state.energy - 2)
      }
    })
  }

  async recordEntryFired(id, date = new Date()) {
    return this._mutate(state => {
      const entry = state.entries.find(item => item.id === id)
      if (entry) entry.lastFiredDay = localDay(date)
      state.lastFiredEntryId = id
      state.lastFiredAt = date.getTime()
    })
  }

  async _mutate(fn) {
    this.queue = this.queue.then(async () => {
      const state = await this.load()
      fn(state)
      return this.save(state)
    })
    return this.queue
  }
}

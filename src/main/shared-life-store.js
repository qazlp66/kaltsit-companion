import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const SHARED_LIFE_COLLECTIONS = Object.freeze(['schedules', 'openTopics', 'gifts', 'dates', 'anniversaries', 'events', 'timeline'])
const SENSITIVE = /(secret|token|password|credential|raw|screen|audio)/i

function defaults() {
  return Object.fromEntries([['version', 1], ...SHARED_LIFE_COLLECTIONS.map(name => [name, []])])
}

function safeObject(input = {}) {
  const result = {}
  for (const [key, value] of Object.entries(input && typeof input === 'object' ? input : {})) {
    if (SENSITIVE.test(key) || ['id', 'createdAt', 'updatedAt'].includes(key)) continue
    if (typeof value === 'string') result[key] = value.slice(0, 2000)
    else if (typeof value === 'number' && Number.isFinite(value)) result[key] = value
    else if (typeof value === 'boolean' || value === null) result[key] = value
    else if (Array.isArray(value)) result[key] = value.slice(0, 50).map(item => typeof item === 'string' ? item.slice(0, 300) : item).filter(item => ['string', 'number', 'boolean'].includes(typeof item))
    else if (value && typeof value === 'object') result[key] = safeObject(value)
  }
  return result
}

function normalizeRecord(input = {}) {
  const createdAt = Number.isFinite(new Date(input.createdAt).getTime()) ? new Date(input.createdAt).toISOString() : new Date().toISOString()
  const updatedAt = Number.isFinite(new Date(input.updatedAt).getTime()) ? new Date(input.updatedAt).toISOString() : createdAt
  return { id: String(input.id || randomUUID()).slice(0, 120), ...safeObject(input), createdAt, updatedAt, sourceEventId: input.sourceEventId ? String(input.sourceEventId).slice(0, 120) : null }
}

function normalizeState(input = {}, maxItems = 300) {
  const state = defaults()
  for (const collection of SHARED_LIFE_COLLECTIONS) state[collection] = (Array.isArray(input?.[collection]) ? input[collection] : []).map(normalizeRecord).slice(-maxItems)
  return state
}

export class SharedLifeStore {
  constructor(root, { profile = 'default', direct = false, maxItems = 300, now = Date.now } = {}) {
    this.profile = String(profile || 'default').replace(/[^a-zA-Z0-9._-]/g, '_')
    this.directory = direct ? root : join(root, 'profiles', this.profile)
    this.file = join(this.directory, 'shared-life.json')
    this.maxItems = Math.max(1, Math.min(2000, Number(maxItems) || 300))
    this.now = now
    this.queue = Promise.resolve()
  }

  _time() {
    const value = this.now()
    return new Date(value).toISOString()
  }

  async load() {
    try { return normalizeState(JSON.parse(await readFile(this.file, 'utf8')), this.maxItems) } catch (error) {
      if (error?.code !== 'ENOENT') {
        await mkdir(this.directory, { recursive: true })
        await rename(this.file, `${this.file}.corrupt-${this.now()}`).catch(() => {})
      }
      return defaults()
    }
  }

  async _save(input) {
    const state = normalizeState(input, this.maxItems)
    await mkdir(this.directory, { recursive: true })
    const temp = `${this.file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
    try {
      await writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temp, this.file)
    } finally { await unlink(temp).catch(() => {}) }
    return state
  }

  _collection(name) {
    if (!SHARED_LIFE_COLLECTIONS.includes(name)) throw new TypeError(`Unknown shared-life collection: ${name}`)
    return name
  }

  mutate(fn) {
    const operation = this.queue.catch(() => {}).then(async () => {
      const state = await this.load()
      await fn(state)
      return this._save(state)
    })
    this.queue = operation
    return operation
  }

  async list(collection) {
    const name = this._collection(collection)
    return structuredClone((await this.load())[name])
  }

  async create(collection, input = {}) {
    const name = this._collection(collection)
    let created
    await this.mutate(state => {
      const timestamp = this._time()
      created = normalizeRecord({ ...input, id: input.id || randomUUID(), createdAt: timestamp, updatedAt: timestamp })
      state[name].push(created)
      state[name] = state[name].slice(-this.maxItems)
    })
    return structuredClone(created)
  }

  async update(collection, id, changes = {}) {
    const name = this._collection(collection)
    let updated = null
    await this.mutate(state => {
      const index = state[name].findIndex(item => item.id === id)
      if (index < 0) return
      updated = normalizeRecord({ ...state[name][index], ...safeObject(changes), id: state[name][index].id, createdAt: state[name][index].createdAt, updatedAt: this._time() })
      state[name][index] = updated
    })
    return structuredClone(updated)
  }

  async remove(collection, id) {
    const name = this._collection(collection)
    let removed = false
    await this.mutate(state => {
      const before = state[name].length
      state[name] = state[name].filter(item => item.id !== id)
      removed = state[name].length !== before
      if (!removed) return
      state.timeline = state.timeline.filter(item => item.entityId !== id && item.sourceEventId !== id)
      if (name === 'events') {
        for (const target of SHARED_LIFE_COLLECTIONS) {
          state[target] = state[target].map(item => {
            if (item.sourceEventId !== id && item.linkedEventId !== id) return item
            return { ...item, sourceEventId: item.sourceEventId === id ? null : item.sourceEventId, linkedEventId: item.linkedEventId === id ? null : item.linkedEventId, archivedReference: true, updatedAt: this._time() }
          })
        }
      }
    })
    return removed
  }

  async snapshot() {
    return structuredClone(await this.load())
  }
}

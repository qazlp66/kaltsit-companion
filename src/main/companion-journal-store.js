import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const day = value => new Date(value).toISOString().slice(0, 10)
const TYPES = new Set(['fragment', 'reflection', 'night-review', 'emotional-processing', 'milestone-mark', 'dream-journal'])
const number = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : 0
const normalizeEntry = input => ({
  id: String(input.id || randomUUID()).slice(0, 120), title: String(input.title || '生活记录').slice(0, 120),
  text: String(input.text || '').slice(0, 4000), createdAt: new Date(input.createdAt || Date.now()).toISOString(),
  sourceEventId: input.sourceEventId ? String(input.sourceEventId).slice(0, 120) : null,
  sourceFragmentId: input.sourceFragmentId ? String(input.sourceFragmentId).slice(0, 120) : null,
  simulated: input.simulated === true,
  type: TYPES.has(input.type) ? input.type : 'fragment',
  moodSnapshot: Object.fromEntries(['valence', 'arousal', 'security', 'fatigue'].map(key => [key, number(input.moodSnapshot?.[key])])),
  stageSnapshot: input.stageSnapshot ? String(input.stageSnapshot).slice(0, 40) : 'familiar',
  timeOfDay: ['morning', 'afternoon', 'evening', 'night'].includes(input.timeOfDay) ? input.timeOfDay : 'morning',
  sourceRefs: [...new Set((Array.isArray(input.sourceRefs) ? input.sourceRefs : []).map(value => String(value).slice(0, 120)).filter(Boolean))].slice(0, 20),
  recalled: input.recalled === true,
  recalledAt: input.recalledAt ? new Date(input.recalledAt).toISOString() : null,
  journalScope: input.journalScope === 'rp-private' ? 'rp-private' : 'daily'
})

export class CompanionJournalStore {
  constructor(root, { profile = 'default', direct = false, dailyLimit = 3 } = {}) {
    this.directory = direct ? root : join(root, 'profiles', String(profile || 'default').replace(/[^a-zA-Z0-9._-]/g, '_'))
    this.file = join(this.directory, 'companion-journal.json')
    this.dailyLimit = Math.max(1, Math.min(10, Number(dailyLimit) || 3))
    this.queue = Promise.resolve()
  }
  async load() { try { const raw = JSON.parse(await readFile(this.file, 'utf8')); return { version: 1, enabled: raw.enabled !== false, entries: (Array.isArray(raw.entries) ? raw.entries : []).map(normalizeEntry).slice(-500) } } catch { return { version: 1, enabled: true, entries: [] } } }
  _mutate(fn) {
    const operation = this.queue.catch(() => {}).then(async () => {
      const state = await this.load(); await fn(state)
      await mkdir(this.directory, { recursive: true })
      const temp = `${this.file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
      try { await writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 }); await rename(temp, this.file) } finally { await unlink(temp).catch(() => {}) }
      return state
    })
    this.queue = operation
    return operation
  }
  async list({ scope = 'daily' } = {}) { return structuredClone((await this.load()).entries.filter(entry => scope === 'all' || entry.journalScope === scope)) }
  async listByType(type, { scope = 'daily' } = {}) { return structuredClone((await this.load()).entries.filter(entry => entry.type === type && (scope === 'all' || entry.journalScope === scope))) }
  async add(input) {
    const entry = normalizeEntry(input)
    await this._mutate(state => {
      state.entries.push(entry)
      const targetDay = day(entry.createdAt)
      const sameDay = state.entries.filter(item => day(item.createdAt) === targetDay)
      if (sameDay.length > this.dailyLimit) {
        const removeIds = new Set(sameDay.slice(0, sameDay.length - this.dailyLimit).map(item => item.id))
        state.entries = state.entries.filter(item => !removeIds.has(item.id))
      }
    })
    return entry
  }
  async remove(id) { let removed = false; await this._mutate(state => { const length = state.entries.length; state.entries = state.entries.filter(item => item.id !== id); removed = length !== state.entries.length }); return removed }
  async removeBySourceEvent(sourceEventId) { await this._mutate(state => { state.entries = state.entries.filter(item => item.sourceEventId !== sourceEventId) }); return true }
  async markRecalled(id) { let found = null; await this._mutate(state => { const entry = state.entries.find(item => item.id === id); if (entry) { entry.recalled = true; entry.recalledAt = new Date().toISOString(); found = structuredClone(entry) } }); return found }
  async setEnabled(enabled) { await this._mutate(state => { state.enabled = Boolean(enabled) }); return Boolean(enabled) }
}

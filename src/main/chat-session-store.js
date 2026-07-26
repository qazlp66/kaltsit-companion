import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { normalizeChatSession, normalizeSessionMessage } from '../core/chat-session.js'

export class ChatSessionStore {
  constructor(file, { maxMessages = 200 } = {}) { this.file = file; this.maxMessages = maxMessages; this.queue = Promise.resolve() }
  async loadState() {
    try {
      const value = JSON.parse(await readFile(this.file, 'utf8'))
      return { version: 1, sessions: (Array.isArray(value?.sessions) ? value.sessions : []).map(item => normalizeChatSession(item, { maxMessages: this.maxMessages })) }
    } catch { return { version: 1, sessions: [] } }
  }
  async saveState(state) {
    await mkdir(dirname(this.file), { recursive: true })
    const temp = `${this.file}.${process.pid}.tmp`
    try { await writeFile(temp, JSON.stringify(state, null, 2), 'utf8'); await rename(temp, this.file) } finally { await unlink(temp).catch(() => {}) }
    return state
  }
  transact(fn) { this.queue = this.queue.then(async () => this.saveState(await fn(await this.loadState()))); return this.queue }
  async list({ includeArchived = true } = {}) {
    const sessions = (await this.loadState()).sessions.filter(item => includeArchived || !item.archived)
    return sessions.sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt)
  }
  async search(query = '') { const q = String(query).trim().toLowerCase(); return (await this.list()).filter(s => !q || `${s.title} ${s.messages.map(m => m.text).join(' ')}`.toLowerCase().includes(q)) }
  async create(input = {}) {
    let created
    await this.transact(state => { created = normalizeChatSession({ ...input, messages: [] }, { maxMessages: this.maxMessages }); state.sessions.unshift(created); return state })
    return created
  }
  async rename(id, title) { return this.update(id, { title }) }
  async update(id, changes = {}) {
    let result = null
    await this.transact(state => { state.sessions = state.sessions.map(item => { if (item.id !== id) return item; result = normalizeChatSession({ ...item, ...changes, id, updatedAt: Date.now() }, { maxMessages: this.maxMessages }); return result }); return state })
    return result
  }
  async append(id, message) {
    const normalized = normalizeSessionMessage(message)
    if (!normalized) return null
    let result = null
    await this.transact(state => { state.sessions = state.sessions.map(item => { if (item.id !== id) return item; result = normalizeChatSession({ ...item, messages: [...item.messages, normalized], updatedAt: Date.now() }, { maxMessages: this.maxMessages }); return result }); return state })
    return result
  }
  async remove(id) { await this.transact(state => { state.sessions = state.sessions.filter(item => item.id !== id); return state }); return true }
  async export(id) { return (await this.list()).find(item => item.id === id) || null }
}

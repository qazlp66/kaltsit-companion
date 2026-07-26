import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

function cleanText(value, max = 2000) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function cleanTags(tags) {
  return [...new Set((Array.isArray(tags) ? tags : [])
    .map(tag => cleanText(tag, 48).toLowerCase())
    .filter(Boolean))].slice(0, 16)
}

function normalizedKey(content) {
  return cleanText(content).toLocaleLowerCase('zh-CN')
}

function recordId(content) {
  return createHash('sha256').update(normalizedKey(content)).digest('hex').slice(0, 20)
}

function validIso(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}

function normalizeRecord(input = {}, now = new Date().toISOString()) {
  const content = cleanText(input.content)
  if (!content) return null
  return {
    id: cleanText(input.id, 64) || recordId(content),
    content,
    tags: cleanTags(input.tags),
    source: cleanText(input.source || 'companion', 64),
    confidence: Math.max(0, Math.min(1, Number(input.confidence ?? 0.7))),
    createdAt: validIso(input.createdAt) || now,
    updatedAt: validIso(input.updatedAt) || now,
    lastUsedAt: validIso(input.lastUsedAt),
    useCount: Math.max(0, Math.floor(Number(input.useCount) || 0)),
    expiresAt: validIso(input.expiresAt)
  }
}

function fresh(record, now) {
  return !record.expiresAt || new Date(record.expiresAt).getTime() > new Date(now).getTime()
}

function searchTerms(query) {
  const chunks = cleanText(query).toLocaleLowerCase('zh-CN').match(/[\p{Script=Han}]+|[a-z0-9]+/gu) || []
  const terms = new Set()
  for (const chunk of chunks) {
    if (!/[\p{Script=Han}]/u.test(chunk)) {
      terms.add(chunk)
      continue
    }
    if (chunk.length <= 4) terms.add(chunk)
    for (let size = 2; size <= Math.min(4, chunk.length); size += 1) {
      for (let index = 0; index <= chunk.length - size; index += 1) terms.add(chunk.slice(index, index + size))
    }
  }
  return [...terms]
}

export class MemoryStore {
  constructor(filePath, { maxRecords = 2000 } = {}) {
    this.filePath = filePath
    this.maxRecords = maxRecords
    this.queue = Promise.resolve()
  }

  async load() {
    try {
      const raw = JSON.parse(await readFile(this.filePath, 'utf8'))
      const records = (Array.isArray(raw.records) ? raw.records : [])
        .map(item => normalizeRecord(item))
        .filter(Boolean)
      return { version: 1, records }
    } catch {
      return { version: 1, records: [] }
    }
  }

  async save(snapshot) {
    const records = (Array.isArray(snapshot?.records) ? snapshot.records : [])
      .map(item => normalizeRecord(item))
      .filter(Boolean)
      .sort((a, b) => b.confidence - a.confidence || b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, this.maxRecords)
    const normalized = { version: 1, records }
    await mkdir(dirname(this.filePath), { recursive: true })
    const temporary = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    await writeFile(temporary, `${JSON.stringify(normalized, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, this.filePath)
    return normalized
  }

  remember(input) {
    const task = async () => {
      const now = new Date().toISOString()
      const incoming = normalizeRecord(input, now)
      if (!incoming) throw new Error('Memory content is required')
      const snapshot = await this.load()
      const key = normalizedKey(incoming.content)
      const existing = snapshot.records.find(record => normalizedKey(record.content) === key)
      if (existing) {
        existing.tags = cleanTags([...existing.tags, ...incoming.tags])
        existing.confidence = Math.max(existing.confidence, incoming.confidence)
        existing.updatedAt = now
        existing.expiresAt = incoming.expiresAt || existing.expiresAt
        existing.source = incoming.source || existing.source
      } else {
        snapshot.records.push(incoming)
      }
      const saved = await this.save(snapshot)
      return saved.records.find(record => record.id === (existing?.id || incoming.id))
    }
    this.queue = this.queue.then(task, task)
    return this.queue
  }

  async search(query, { limit = 8, now = new Date().toISOString() } = {}) {
    const terms = searchTerms(query)
    if (terms.length === 0) return []
    const snapshot = await this.load()
    return snapshot.records
      .filter(record => fresh(record, now))
      .map(record => {
        const content = record.content.toLocaleLowerCase('zh-CN')
        const tags = record.tags.join(' ')
        const score = terms.reduce((total, term) => total
          + (content.includes(term) ? 3 : 0)
          + (tags.includes(term) ? 2 : 0), 0)
          + record.confidence
          + Math.min(record.useCount, 10) * 0.05
        return { record, score }
      })
      .filter(item => item.score > 1)
      .sort((a, b) => b.score - a.score || b.record.updatedAt.localeCompare(a.record.updatedAt))
      .slice(0, Math.max(1, Math.min(50, limit)))
      .map(item => item.record)
  }
}

const MAX_CONTENT = 4000

function cleanText(value, max = MAX_CONTENT) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max)
}

export function parseMemoryDirective(text, mode = 'desktop-task') {
  const value = cleanText(text, 1000)
  const directives = [
    [/^两个端都记住[：:]\s*(.+)$/u, 'shared'],
    [/^只让QQ凯尔希记住[：:]\s*(.+)$/iu, 'astrbot-private'],
    [/^只让桌宠记住[：:]\s*(.+)$/u, mode === 'desktop-rp' ? 'desktop-rp' : 'desktop-task'],
    [/^记住[：:]\s*(.+)$/u, mode === 'desktop-rp' ? 'desktop-rp' : 'desktop-task']
  ]
  for (const [pattern, scope] of directives) {
    const match = value.match(pattern)
    if (match?.[1]) return { scope, content: cleanText(match[1]) }
  }
  return null
}

const LABELS = {
  shared: '共享核心记忆',
  'astrbot-private': 'AstrBot 私有记忆',
  'desktop-task': '桌宠任务私有记忆',
  'desktop-rp': '桌宠 RP 私有记忆'
}

export function mergeVisibleMemories(relevant = [], allVisible = []) {
  const merged = []
  const seen = new Set()
  const add = item => {
    if (!item || !item.content) return
    const key = item.id || `${item.scope}:${item.content}`
    if (seen.has(key)) return
    seen.add(key)
    merged.push(item)
  }
  allVisible.filter(item => item.scope === 'shared').forEach(add)
  relevant.forEach(add)
  return merged
}

export function formatMemoryContext(memories = []) {
  const groups = new Map()
  for (const item of Array.isArray(memories) ? memories : []) {
    if (!LABELS[item?.scope]) continue
    const content = cleanText(item.content, 1200)
    if (!content) continue
    if (!groups.has(item.scope)) groups.set(item.scope, [])
    groups.get(item.scope).push(content)
  }
  const blocks = []
  for (const scope of ['shared', 'astrbot-private', 'desktop-task', 'desktop-rp']) {
    const items = groups.get(scope)
    if (!items?.length) continue
    blocks.push(`【${LABELS[scope]}】\n${items.map(item => `- ${item}`).join('\n')}`)
  }
  return blocks.join('\n\n')
}

export class MemoryHubClient {
  constructor({ endpoint = '', token = '', subjectId = 'gxy', personaId = 'kaltsit', fetchImpl = globalThis.fetch, timeoutMs = 10_000 } = {}) {
    this.endpoint = String(endpoint || '').replace(/\/$/, '')
    this.token = String(token || '')
    this.subjectId = cleanText(subjectId, 96) || 'gxy'
    this.personaId = cleanText(personaId, 96) || 'kaltsit'
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
  }

  get configured() {
    return Boolean(this.endpoint && this.token)
  }

  async request(path, payload) {
    if (!this.configured) return null
    const response = await this.fetchImpl(`${this.endpoint}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.timeoutMs)
    })
    if (!response.ok) throw new Error(`Memory Hub HTTP ${response.status}`)
    const data = await response.json()
    if (!data?.ok) throw new Error(String(data?.error || 'Memory Hub response error'))
    return data
  }

  async health() {
    if (!this.configured) return false
    try {
      const response = await this.fetchImpl(`${this.endpoint}/health`, { signal: AbortSignal.timeout(this.timeoutMs) })
      return response.ok
    } catch {
      return false
    }
  }

  async search({ reader, query = '', limit = 12 } = {}) {
    if (!this.configured) return []
    try {
      const data = await this.request('/v1/memory/search', {
        subject_id: this.subjectId, persona_id: this.personaId,
        reader, query: cleanText(query, 500), limit
      })
      return Array.isArray(data?.memories) ? data.memories : []
    } catch {
      return []
    }
  }

  async remember({ scope, content, source = 'desktop', category = 'fact', confidence = 1, sensitivity = 'low' } = {}) {
    const data = await this.request('/v1/memory/upsert', {
      subject_id: this.subjectId, persona_id: this.personaId,
      scope, source, content: cleanText(content), category, confidence, sensitivity
    })
    return data?.memory || null
  }
}

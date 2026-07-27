const TYPES = new Set(['identity', 'relationship', 'shared-life', 'user-model', 'emotion-expression', 'scene'])
const SCOPES = new Set(['daily', 'task', 'rp'])
const MODES = new Set(['always', 'keyword', 'state', 'scene'])
const unique = value => [...new Set((Array.isArray(value) ? value : []).map(item => String(item || '').trim()).filter(Boolean))]
const scopes = value => unique(value).filter(item => SCOPES.has(item))
const safeId = value => String(value || '').trim().replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 100)
const number = (value, fallback = 100) => Number.isFinite(Number(value)) ? Math.max(-1000, Math.min(1000, Number(value))) : fallback

export function normalizeWorldbookEntry(input = {}, index = 0) {
  return {
    id: safeId(input.id || `entry-${index + 1}`),
    keys: unique(input.keys).slice(0, 40),
    mode: MODES.has(input.mode) ? input.mode : 'keyword',
    content: String(input.content || '').trim().slice(0, 12000),
    priority: number(input.priority),
    enabled: input.enabled !== false,
    scope: scopes(input.scope).length ? scopes(input.scope) : ['daily', 'task', 'rp'],
    conditions: input.conditions && typeof input.conditions === 'object' ? structuredClone(input.conditions) : {},
    behavior: input.behavior && typeof input.behavior === 'object' ? structuredClone(input.behavior) : {},
    sourceRefs: unique(input.sourceRefs).slice(0, 20),
    confidence: Math.max(0, Math.min(1, Number(input.confidence ?? 1))),
    editable: input.editable !== false
  }
}

export function normalizeCompanionWorldbook(input = {}) {
  const now = new Date().toISOString()
  return {
    id: safeId(input.id || input.name || `worldbook-${Date.now()}`),
    name: String(input.name || '未命名世界书').trim().slice(0, 120),
    type: TYPES.has(input.type) ? input.type : 'scene',
    description: String(input.description || '').trim().slice(0, 1000),
    enabled: input.enabled !== false,
    scope: scopes(input.scope).length ? scopes(input.scope) : ['daily', 'task', 'rp'],
    priority: number(input.priority),
    source: ['builtin', 'manual', 'imported'].includes(input.source) ? input.source : 'manual',
    editable: input.editable !== false,
    version: 1,
    createdAt: new Date(input.createdAt || now).toISOString(),
    updatedAt: new Date(input.updatedAt || now).toISOString(),
    entries: (Array.isArray(input.entries) ? input.entries : []).map(normalizeWorldbookEntry).filter(entry => entry.id && entry.content).slice(0, 500)
  }
}

function conditionMatches(entry, context) {
  for (const [key, expected] of Object.entries(entry.conditions || {})) {
    const actual = context?.[key]
    if (Array.isArray(expected) ? !expected.includes(actual) : expected !== actual) return false
  }
  return true
}

export function matchCompanionWorldbooks({ text = '', mode = 'daily', worldbooks = [], context = {} } = {}) {
  const safeMode = SCOPES.has(mode) ? mode : 'daily'
  const normalizedText = String(text).toLocaleLowerCase()
  const matches = []
  for (const rawBook of worldbooks) {
    const book = normalizeCompanionWorldbook(rawBook)
    if (!book.enabled || !book.scope.includes(safeMode)) continue
    for (const entry of book.entries) {
      if (!entry.enabled || !entry.scope.includes(safeMode) || !conditionMatches(entry, context)) continue
      const hit = entry.mode === 'always' || entry.mode === 'state' || entry.mode === 'scene' || entry.keys.some(key => normalizedText.includes(key.toLocaleLowerCase()))
      if (!hit) continue
      matches.push({ worldbookId: book.id, entryId: entry.id, content: entry.content, type: book.type, priority: book.priority + entry.priority, behavior: entry.behavior, sourceRefs: entry.sourceRefs })
    }
  }
  return matches.sort((a, b) => b.priority - a.priority || a.worldbookId.localeCompare(b.worldbookId))
}

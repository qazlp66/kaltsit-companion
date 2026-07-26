const DEFAULT_COOLDOWN_MS = 30_000

export function classifyCredentialFailure({ status = 0, message = '' } = {}) {
  const code = Number(status) || 0
  const detail = String(message || '').toLowerCase()
  if (code === 401 || code === 403) return { kind: 'invalid' }
  if (code === 429 && /quota|billing|credit|insufficient|exhaust/.test(detail)) return { kind: 'exhausted' }
  if (code === 429 || code >= 500 || code === 0) return { kind: 'cooldown' }
  return { kind: 'cooldown' }
}

export class CredentialPool {
  constructor(entries = [], { now = () => Date.now(), cooldownMs = DEFAULT_COOLDOWN_MS } = {}) {
    this.now = now
    this.cooldownMs = cooldownMs
    this.entries = entries
      .filter(item => item && String(item.secret || '').trim())
      .map((item, index) => ({
        id: `credential-${index + 1}`,
        secret: String(item.secret).trim(),
        priority: Number.isFinite(item.priority) ? item.priority : index,
        state: 'ready',
        cooldownUntil: 0,
        failures: 0,
        lastUsedAt: 0
      }))
  }

  acquire() {
    const now = this.now()
    for (const entry of this.entries) {
      if (entry.state === 'cooldown' && entry.cooldownUntil <= now) entry.state = 'ready'
    }
    const available = this.entries
      .filter(entry => entry.state === 'ready')
      .sort((a, b) => a.priority - b.priority || a.lastUsedAt - b.lastUsedAt)
    const entry = available[0]
    if (!entry) return null
    entry.lastUsedAt = now
    return { id: entry.id, secret: entry.secret }
  }

  recordSuccess(id) {
    const entry = this.entries.find(item => item.id === id)
    if (!entry) return
    entry.state = 'ready'
    entry.cooldownUntil = 0
    entry.failures = 0
  }

  recordFailure(id, failure = {}) {
    const entry = this.entries.find(item => item.id === id)
    if (!entry) return
    const classification = classifyCredentialFailure(failure)
    entry.failures += 1
    if (classification.kind === 'invalid' || classification.kind === 'exhausted') {
      entry.state = classification.kind
      entry.cooldownUntil = 0
      return
    }
    const boundedBackoff = Math.min(this.cooldownMs * (2 ** Math.max(0, entry.failures - 1)), 5 * 60_000)
    entry.state = 'cooldown'
    entry.cooldownUntil = Number(failure.retryAt) || this.now() + boundedBackoff
  }

  snapshot() {
    const now = this.now()
    const counts = { total: this.entries.length, ready: 0, cooldown: 0, invalid: 0, exhausted: 0 }
    for (const entry of this.entries) {
      if (entry.state === 'cooldown' && entry.cooldownUntil <= now) entry.state = 'ready'
      counts[entry.state] += 1
    }
    return counts
  }
}

const SAFE_SCOPES = new Set(['task', 'rp'])

function clean(value, limit) {
  return String(value || '').trim().slice(0, limit)
}

export class ConversationContext {
  constructor({ maxTurns = 8, maxMessageChars = 1200 } = {}) {
    this.maxTurns = Math.max(1, Number(maxTurns) || 8)
    this.maxMessageChars = Math.max(100, Number(maxMessageChars) || 1200)
    this.buckets = new Map([['task', []], ['rp', []]])
  }

  messages(scope = 'task') {
    const key = SAFE_SCOPES.has(scope) ? scope : 'task'
    return this.buckets.get(key).map(message => ({ ...message }))
  }

  record(scope = 'task', userText = '', assistantText = '') {
    const key = SAFE_SCOPES.has(scope) ? scope : 'task'
    const user = clean(userText, this.maxMessageChars)
    const assistant = clean(assistantText, this.maxMessageChars)
    if (!user || !assistant) return this.messages(key)
    const next = [
      ...this.buckets.get(key),
      { role: 'user', content: user },
      { role: 'assistant', content: assistant }
    ].slice(-(this.maxTurns * 2))
    this.buckets.set(key, next)
    return this.messages(key)
  }

  clear(scope = 'task') {
    const key = SAFE_SCOPES.has(scope) ? scope : 'task'
    this.buckets.set(key, [])
  }
}

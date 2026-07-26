const DEFAULT_TIMEOUT_MS = 180_000
const STREAM_TIMEOUT_MS = 120_000
import { normalizeAgentStreamPayload } from '../core/agent-stream-events.js'

function parseSSELine(line) {
  const trimmed = line.trim()
  if (!trimmed.startsWith('data:')) return null
  const data = trimmed.slice(5).trim()
  if (data === '[DONE]') return { done: true }
  try { return JSON.parse(data) } catch { return null }
}

function extractStreamDelta(payload) {
  const delta = payload?.choices?.[0]?.delta
  if (!delta) return ''
  return String(delta.content || delta.text || '').trim()
}

export function selectAgentModel() {
  return 'kaltsit-agent'
}

export function parseEnvText(text = '') {
  const values = {}
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index < 1) continue
    const key = line.slice(0, index).trim()
    let value = line.slice(index + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    values[key] = value
  }
  return values
}

function cleanError(text, secret) {
  return String(text || '').replaceAll(secret || '__no_secret__', '[redacted]').slice(0, 400)
}

export class HermesAgentClient {
  constructor({ endpoint = 'http://127.0.0.1:8642', key, model = 'openai/gpt-5.6-sol', sessionKey = 'kaltsit-companion:default', fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    this.endpoint = String(endpoint).replace(/\/$/, '')
    this.key = key
    this.model = model
    this.sessionKey = sessionKey
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
  }

  async health() {
    const response = await this.fetchImpl(`${this.endpoint}/health`, {
      headers: { Authorization: `Bearer ${this.key}` },
      signal: AbortSignal.timeout(Math.min(this.timeoutMs, 15_000))
    })
    return response.ok
  }

  async chat(messages, { signal, sessionKey = this.sessionKey } = {}) {
    if (!this.key) throw new Error('Hermes API Server key is not configured')
    const timeout = AbortSignal.timeout(this.timeoutMs)
    const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
    const response = await this.fetchImpl(`${this.endpoint}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        'X-Hermes-Session-Key': sessionKey
      },
      body: JSON.stringify({ model: this.model, messages, stream: false }),
      signal: combinedSignal
    })
    if (!response.ok) {
      const detail = cleanError(await response.text(), this.key)
      throw new Error(`Hermes API ${response.status}: ${detail}`)
    }
    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.trim()) throw new Error('Hermes API returned an empty response')
    return content.trim()
  }

  async stopRun(runId) {
    if (!runId) return false
    const response = await this.fetchImpl(`${this.endpoint}/v1/runs/${encodeURIComponent(runId)}/stop`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' },
      body: '{}'
    })
    return response.ok
  }

  async *runEventStream(messages, { signal, sessionKey = this.sessionKey } = {}) {
    if (!this.key) throw new Error('Hermes API Server key is not configured')
    const input = Array.isArray(messages) ? messages : []
    const system = input.filter(message => message?.role === 'system').map(message => String(message.content || '')).filter(Boolean).join('\n\n')
    const history = input.filter(message => message?.role !== 'system').slice(0, -1)
    const user = input.filter(message => message?.role !== 'system').at(-1)
    const start = await this.fetchImpl(`${this.endpoint}/v1/runs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', 'X-Hermes-Session-Key': sessionKey },
      body: JSON.stringify({ model: this.model, input: String(user?.content || ''), instructions: system || undefined, conversation_history: history }),
      signal
    })
    if (!start.ok) throw new Error(`Hermes runs API ${start.status}: ${cleanError(await start.text(), this.key)}`)
    const started = await start.json()
    const runId = String(started?.run_id || '')
    if (!runId) throw new Error('Hermes runs API returned no run_id')
    yield { type: 'response.started', responseId: runId }
    try {
      const response = await this.fetchImpl(`${this.endpoint}/v1/runs/${encodeURIComponent(runId)}/events`, {
        headers: { Authorization: `Bearer ${this.key}` }, signal
      })
      if (!response.ok) throw new Error(`Hermes run events ${response.status}: ${cleanError(await response.text(), this.key)}`)
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() || ''
        for (const line of lines) {
          const parsed = parseSSELine(line)
          if (!parsed || parsed.done) continue
          for (const event of normalizeAgentStreamPayload(parsed)) yield event
        }
      }
      buffer += decoder.decode()
      if (buffer.trim()) {
        const parsed = parseSSELine(buffer)
        if (parsed && !parsed.done) for (const event of normalizeAgentStreamPayload(parsed)) yield event
      }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') await this.stopRun(runId).catch(() => false)
      throw error
    }
  }

  async *chatEventStream(messages, { signal, sessionKey = this.sessionKey } = {}) {
    if (!this.key) throw new Error('Hermes API Server key is not configured')
    const timeout = AbortSignal.timeout(STREAM_TIMEOUT_MS)
    const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
    const response = await this.fetchImpl(`${this.endpoint}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        'X-Hermes-Session-Key': sessionKey
      },
      body: JSON.stringify({ model: this.model, messages, stream: true }),
      signal: combinedSignal
    })
    if (!response.ok) {
      const detail = cleanError(await response.text(), this.key)
      throw new Error(`Hermes API ${response.status}: ${detail}`)
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    const consumeLine = line => {
      const parsed = parseSSELine(line)
      if (!parsed || parsed.done) return parsed?.done ? { done: true, events: [] } : { done: false, events: [] }
      return { done: false, events: normalizeAgentStreamPayload(parsed) }
    }
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() || ''
      for (const line of lines) {
        const normalized = consumeLine(line)
        if (normalized.done) return
        for (const event of normalized.events) yield event
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) {
      const normalized = consumeLine(buffer)
      if (!normalized.done) for (const event of normalized.events) yield event
    }
  }

  async *chatStream(messages, options = {}) {
    for await (const event of this.chatEventStream(messages, options)) {
      if (event.type === 'text.delta' && event.text) yield event.text
    }
  }
}

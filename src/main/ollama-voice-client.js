const DEFAULT_ENDPOINT = 'http://127.0.0.1:11434'
const DEFAULT_MODEL = 'gemma4-e4b-uncensored:latest'
const REQUEST_TIMEOUT_MS = 20_000
const MAX_SYSTEM_CHARS = 2400

function normalizeEndpoint(value = DEFAULT_ENDPOINT) {
  return String(value || DEFAULT_ENDPOINT).trim().replace(/\/+$/, '')
}

function finishSentence(value) {
  const text = String(value || '').trim()
  if (!text) throw new Error('Ollama voice returned an empty response')
  return /[。！？.!?]$/.test(text) ? text : `${text}。`
}

function compactMessages(messages = []) {
  return messages.map(message => {
    if (message?.role !== 'system') return message
    const content = String(message.content || '')
    if (content.length <= MAX_SYSTEM_CHARS) return { ...message, content }
    const marker = '\n【中间记忆已为实时语音压缩】\n'
    const headSize = 1000
    const tailSize = MAX_SYSTEM_CHARS - headSize - marker.length
    return { ...message, content: `${content.slice(0, headSize)}${marker}${content.slice(-tailSize)}` }
  })
}

export class OllamaVoiceClient {
  constructor({
    endpoint = DEFAULT_ENDPOINT,
    model = DEFAULT_MODEL,
    fetchImpl = globalThis.fetch,
    timeoutMs = REQUEST_TIMEOUT_MS
  } = {}) {
    this.endpoint = normalizeEndpoint(endpoint)
    this.model = String(model || DEFAULT_MODEL).trim()
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
  }

  async available() {
    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: 'HEAD',
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 1_500))
      })
      return response.ok
    } catch {
      return false
    }
  }

  async chat(messages, { signal } = {}) {
    const timeout = AbortSignal.timeout(this.timeoutMs)
    const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
    const response = await this.fetchImpl(`${this.endpoint}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        think: false,
        keep_alive: '30m',
        messages: compactMessages(messages),
        options: {
          num_ctx: 8192,
          num_predict: 80,
          temperature: 0.62,
          stop: ['\n\n']
        }
      }),
      signal: combinedSignal
    })
    if (!response.ok) {
      const detail = String(await response.text().catch(() => '')).trim().slice(0, 160)
      throw new Error(`Ollama voice ${response.status}${detail ? `: ${detail}` : ''}`)
    }
    const payload = await response.json()
    return finishSentence(payload?.message?.content)
  }
}

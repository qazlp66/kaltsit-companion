import { buildRealtimeSessionConfig } from './realtime-config.js'

const CLIENT_SECRET_URL = 'https://api.openai.com/v1/realtime/client_secrets'
const CALLS_URL = 'https://api.openai.com/v1/realtime/calls'

async function readFailure(response) {
  try {
    const payload = await response.json()
    return String(payload?.error?.message || payload?.message || `HTTP ${response.status}`).slice(0, 240)
  } catch {
    return `HTTP ${response.status}`
  }
}

export class RealtimeSessionBroker {
  constructor({ pool, fetchImpl = globalThis.fetch, model = 'gpt-realtime-2.1-mini' } = {}) {
    this.pool = pool
    this.fetchImpl = fetchImpl
    this.model = model
  }

  status() {
    const pool = this.pool?.snapshot?.() || { total: 0, ready: 0, cooldown: 0, invalid: 0, exhausted: 0 }
    return {
      configured: pool.total > 0,
      available: pool.ready > 0,
      model: this.model,
      output: 'text',
      tts: 'minimax',
      pool
    }
  }

  async createSession({ instructions = '', voicePreferences = {} } = {}) {
    if (typeof this.fetchImpl !== 'function') throw new Error('OpenAI Realtime transport is unavailable')
    const attempts = this.pool?.snapshot?.().total || 0
    if (!attempts) throw new Error('没有可用的 OpenAI Realtime 凭证')
    let lastError = null

    for (let index = 0; index < attempts; index += 1) {
      const credential = this.pool.acquire()
      if (!credential) break
      try {
        const config = buildRealtimeSessionConfig({ model: this.model, instructions, voicePreferences })
        const response = await this.fetchImpl(CLIENT_SECRET_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${credential.secret}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ session: config.session }),
          signal: AbortSignal.timeout(20_000)
        })
        if (!response.ok) {
          const message = await readFailure(response)
          const retryAfter = Number(response.headers.get('retry-after') || 0)
          this.pool.recordFailure(credential.id, {
            status: response.status,
            message,
            retryAt: retryAfter > 0 ? Date.now() + retryAfter * 1000 : 0
          })
          lastError = new Error(`Realtime 会话创建失败：${message}`)
          continue
        }
        const payload = await response.json()
        const secret = String(payload?.value || payload?.client_secret?.value || '').trim()
        if (!secret) {
          this.pool.recordFailure(credential.id, { status: 502, message: 'missing client secret' })
          lastError = new Error('Realtime 服务未返回短期凭证')
          continue
        }
        this.pool.recordSuccess(credential.id)
        return {
          clientSecret: secret,
          expiresAt: Number(payload?.expires_at || payload?.client_secret?.expires_at || 0),
          callsUrl: CALLS_URL,
          model: this.model,
          output: 'text'
        }
      } catch (error) {
        this.pool.recordFailure(credential.id, { status: 0, message: error?.message })
        lastError = new Error(`Realtime 网络连接失败：${String(error?.message || error).slice(0, 180)}`)
      }
    }
    throw lastError || new Error('没有健康的 OpenAI Realtime 凭证，已切换本地语音链路')
  }
}

const DEFAULT_TIMEOUT_MS = 30_000

function normalizeRpSettings(value) {
  if (!value || typeof value !== 'object') return value
  const source = Array.isArray(value.worldbook_presets)
    ? value.worldbook_presets
    : (value.worldbook_preset ? [value.worldbook_preset] : [])
  const worldbookPresets = [...new Set(source.map(item => String(item || '').trim()).filter(Boolean))]
  const { worldbook_preset: _legacyWorldbook, ...settings } = value
  return { ...settings, worldbook_presets: worldbookPresets }
}

function sanitizeUrl(url) {
  return String(url || '').replace(/\/$/, '')
}

export class RPBridgeClient {
  constructor({ endpoint, adultConfirmed = false, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    this.endpoint = sanitizeUrl(endpoint)
    this.adultConfirmed = adultConfirmed
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
  }

  async health() {
    if (!this.endpoint) return false
    try {
      const response = await this.fetchImpl(`${this.endpoint}/vibe`, {
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 10_000))
      })
      return response.ok
    } catch {
      return false
    }
  }

  async chat({ messages, bodyProfile = null, rpSettings = null } = {}) {
    if (!this.endpoint) throw new Error('RP 桥接地址未配置')
    if (!this.adultConfirmed) throw new Error('RP 模式需要成年确认')
    if (!Array.isArray(messages) || !messages.length) throw new Error('RP 消息不能为空')
    const response = await this.fetchImpl(`${this.endpoint}/vibe/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adult_confirmed: true,
        messages,
        body_profile: bodyProfile,
        rp_settings: normalizeRpSettings(rpSettings)
      }),
      signal: AbortSignal.timeout(120_000)
    })
    if (!response.ok) {
      let detail = `HTTP ${response.status}`
      try {
        const payload = await response.json()
        detail = String(payload?.error || detail)
      } catch {}
      throw new Error(`RP 桥接失败：${detail}`)
    }
    const data = await response.json()
    if (!data?.ok) throw new Error(data?.error || 'RP 桥接返回异常')
    return {
      reply: String(data.reply || ''),
      vibeAction: data.vibe_action || null,
      state: data.state || null
    }
  }
}

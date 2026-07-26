const DEFAULTS = Object.freeze({ enabled: true, voice: false, cooldownMinutes: 90, dailyLimit: 6 })

function clamp(value, min, max, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback
}

export function normalizeProactivePreferences(value = {}) {
  return {
    enabled: value.enabled === undefined ? DEFAULTS.enabled : Boolean(value.enabled),
    voice: value.voice === undefined ? DEFAULTS.voice : Boolean(value.voice),
    cooldownMinutes: clamp(value.cooldownMinutes, 15, 360, DEFAULTS.cooldownMinutes),
    dailyLimit: clamp(value.dailyLimit, 1, 12, DEFAULTS.dailyLimit)
  }
}

export function shouldSpeakProactive({ proactiveVoice = false, speakerEnabled = false } = {}) {
  return Boolean(proactiveVoice && speakerEnabled)
}

const clamp = (value, min, max, fallback) => { const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback }
export function normalizeVoicePreferences(value = {}) {
  return {
    silenceMs: Math.round(clamp(value.silenceMs, 300, 2000, 1100)),
    prerollMs: Math.round(clamp(value.prerollMs, 100, 800, 450)),
    noiseGate: clamp(value.noiseGate, 0.005, 0.08, 0.018),
    bargeIn: value.bargeIn === undefined ? true : Boolean(value.bargeIn),
    bargeThreshold: clamp(value.bargeThreshold, 0.008, 0.08, 0.012),
    speed: clamp(value.speed, 0.8, 1.2, 0.98),
    pitch: clamp(value.pitch, -6, 6, 0),
    volume: clamp(value.volume, 0.5, 1.5, 1),
    progressSpeech: ['final-only', 'key-progress', 'all-safe'].includes(value.progressSpeech) ? value.progressSpeech : 'final-only'
  }
}

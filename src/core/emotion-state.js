const clamp = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : fallback
}

export function normalizeEmotionState(input = {}) {
  const baselineInput = input?.baseline || {}
  const baseline = {
    valence: clamp(baselineInput.valence, 55),
    arousal: clamp(baselineInput.arousal, 35),
    security: clamp(baselineInput.security, 60),
    fatigue: clamp(baselineInput.fatigue, 25)
  }
  return {
    valence: clamp(input.valence, baseline.valence),
    arousal: clamp(input.arousal, baseline.arousal),
    security: clamp(input.security, baseline.security),
    fatigue: clamp(input.fatigue, baseline.fatigue),
    baseline,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : null
  }
}

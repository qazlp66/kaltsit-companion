export const PET_SCALE_MIN = 0.3
export const PET_SCALE_MAX = 1.6
export const PET_SCALE_STEP = 0.1

export function normalizePetScale(value) {
  const numeric = Number(value)
  const safe = Number.isFinite(numeric) ? numeric : 1
  const stepped = Math.round(safe / PET_SCALE_STEP) * PET_SCALE_STEP
  return Math.max(PET_SCALE_MIN, Math.min(PET_SCALE_MAX, Number(stepped.toFixed(1))))
}

export function petWindowSizeForScale(scale) {
  const value = normalizePetScale(scale)
  if (value <= 1) {
    const progress = (value - PET_SCALE_MIN) / (1 - PET_SCALE_MIN)
    return {
      width: Math.round(280 + 80 * progress),
      height: Math.round(360 + 180 * progress),
      scale: value
    }
  }
  const growth = value - 1
  return { width: Math.round(360 + 220 * growth), height: Math.round(540 + 360 * growth), scale: value }
}

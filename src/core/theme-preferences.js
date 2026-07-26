const clamp = (value, min, max, fallback) => { const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback }
export function normalizeThemePreferences(value = {}) {
  return {
    accent: /^#[0-9a-f]{6}$/i.test(String(value.accent || '')) ? value.accent : '#b7d532',
    opacity: clamp(value.opacity, 0.35, 0.98, 0.88),
    blur: clamp(value.blur, 0, 30, 12),
    fontScale: clamp(value.fontScale, 0.8, 1.4, 1),
    motion: ['full', 'low', 'reduced'].includes(value.motion) ? value.motion : 'full',
    backgroundAsset: /^profile-asset:\/[a-z0-9._-]+$/i.test(String(value.backgroundAsset || '')) ? value.backgroundAsset : ''
  }
}

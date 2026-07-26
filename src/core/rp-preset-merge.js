import { PARAMETER_PROFILES, RP_MODELS } from './workspace-preferences.js'

const uniqueStrings = value => [...new Set((Array.isArray(value) ? value : []).map(item => String(item || '').trim()).filter(Boolean))]
const allowed = (value, values, fallback) => values.includes(value) ? value : fallback

export function normalizeRpSettings(value = {}) {
  const hasMulti = Array.isArray(value?.worldbook_presets)
  const worldbooks = hasMulti ? value.worldbook_presets : (value?.worldbook_preset ? [value.worldbook_preset] : [])
  const result = {
    model: allowed(value?.model, RP_MODELS, 'MiniMax-M2.7'),
    parameter_profile: allowed(value?.parameter_profile, PARAMETER_PROFILES, 'balanced'),
    worldbook_presets: uniqueStrings(worldbooks),
    config_presets: uniqueStrings(value?.config_presets)
  }
  if (Number.isFinite(Number(value?.proactivity))) result.proactivity = Math.max(0, Math.min(10, Number(value.proactivity)))
  if (value?.narrative !== undefined) result.narrative = String(value.narrative)
  return result
}

export function mergeConfigPresets(presets = []) {
  let proactivity = 0
  const worldbooks = []
  const seen = new Set()
  let narrative
  let model
  let parameterProfile
  for (const raw of Array.isArray(presets) ? presets : []) {
    const sourceWorldbooks = Array.isArray(raw?.worldbook_presets)
      ? raw.worldbook_presets
      : (raw?.worldbook_preset ? [raw.worldbook_preset] : [])
    for (const book of uniqueStrings(sourceWorldbooks)) {
      if (!seen.has(book)) { seen.add(book); worldbooks.push(book) }
    }
    if (Number.isFinite(Number(raw?.proactivity))) proactivity = Math.max(proactivity, Number(raw.proactivity))
    if (raw?.narrative !== undefined) narrative = String(raw.narrative)
    if (raw?.model !== undefined && RP_MODELS.includes(raw.model)) model = raw.model
    if (raw?.parameter_profile !== undefined && PARAMETER_PROFILES.includes(raw.parameter_profile)) parameterProfile = raw.parameter_profile
  }
  const merged = {
    proactivity: Math.max(0, Math.min(10, proactivity)),
    worldbook_presets: worldbooks,
    model: model || 'MiniMax-M2.7',
    parameter_profile: parameterProfile || 'balanced'
  }
  if (narrative !== undefined) merged.narrative = narrative
  return merged
}

export const PARAMETER_PROFILES = Object.freeze(['creative', 'balanced', 'precise', 'nsfw_raw'])
export const RP_MODELS = Object.freeze(['MiniMax-M2.7', 'gpt-5.5', 'gpt-5.6-sol'])
import { normalizeThemePreferences } from './theme-preferences.js'
import { normalizeVoicePreferences } from './voice-preferences.js'
import { normalizePrivacyPreferences, normalizeShortcutPreferences } from './customization-preferences.js'
import { normalizeToolPermissions } from './tool-permissions.js'
import { normalizeCompanionExpressionProfile } from './companion-expression-profile.js'
import { normalizeRealityLinkPermissions } from './reality-link-permissions.js'

const oneOf = (value, allowed, fallback) => allowed.includes(value) ? value : fallback
const clamp = (value, min, max, fallback) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback
}
const bool = (value, fallback) => value === undefined ? fallback : Boolean(value)
const strings = value => [...new Set((Array.isArray(value) ? value : []).map(item => String(item || '').trim()).filter(Boolean))]

export function normalizeWorkspacePreferences(value = {}) {
  const layout = value?.layout || {}
  const appearance = value?.appearance || {}
  const routing = value?.routing || {}
  const voice = value?.voice || {}
  const tools = value?.tools || {}
  const proactive = value?.proactive || {}
  const memory = value?.memory || {}
  const shortcuts = value?.shortcuts || {}
  const rp = value?.rp || {}
  const companion = value?.companion || {}
  return {
    version: 1,
    layout: {
      leftWidth: Math.round(clamp(layout.leftWidth, 180, 420, 260)),
      rightWidth: Math.round(clamp(layout.rightWidth, 220, 520, 320)),
      leftCollapsed: bool(layout.leftCollapsed, false),
      rightCollapsed: bool(layout.rightCollapsed, false),
      density: oneOf(layout.density, ['compact', 'standard', 'comfortable'], 'standard')
    },
    appearance: normalizeThemePreferences({ ...appearance, opacity: appearance.opacity ?? appearance.glassOpacity, motion: appearance.reducedMotion ? 'reduced' : appearance.motion }),
    routing: {
      taskRoute: oneOf(routing.taskRoute, ['hermes-agent', 'auto', 'chat-only'], 'hermes-agent'),
      voiceRoute: oneOf(routing.voiceRoute, ['auto', 'always-agent', 'chat-only'], 'auto')
    },
    voice: normalizeVoicePreferences(voice),
    tools: normalizeToolPermissions(tools),
    proactive: {
      enabled: bool(proactive.enabled, true),
      voice: bool(proactive.voice, false),
      cooldownMinutes: Math.round(clamp(proactive.cooldownMinutes, 15, 360, 90)),
      dailyLimit: Math.round(clamp(proactive.dailyLimit, 1, 12, 6))
    },
    memory: normalizePrivacyPreferences(memory),
    shortcuts: normalizeShortcutPreferences(shortcuts),
    companion: {
      expression: normalizeCompanionExpressionProfile(companion.expression),
      realityLinks: normalizeRealityLinkPermissions(companion.realityLinks)
    },
    rp: {
      model: oneOf(rp.model, RP_MODELS, 'MiniMax-M2.7'),
      parameter_profile: oneOf(rp.parameter_profile, PARAMETER_PROFILES, 'balanced'),
      worldbook_presets: strings(rp.worldbook_presets),
      config_presets: strings(rp.config_presets)
    }
  }
}

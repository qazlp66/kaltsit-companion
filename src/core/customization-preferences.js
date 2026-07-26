const unique = value => { const seen = new Set(); const result = []; for (const raw of Array.isArray(value) ? value : []) { const item = String(raw || '').trim(); const key = item.toLowerCase(); if (item && !seen.has(key)) { seen.add(key); result.push(item) } } return result }
export function normalizePrivacyPreferences(value = {}) {
  return { autoRemember: Boolean(value.autoRemember), saveScreenshots: false, blockedApps: unique(value.blockedApps), denyPatterns: unique(value.denyPatterns).slice(0, 32) }
}
const RESERVED = new Set(['Alt+F4', 'Ctrl+Alt+Delete', 'Win+L'])
export function normalizeShortcutPreferences(value = {}) {
  const keys = new Set()
  const actions = []
  for (const raw of Array.isArray(value.actions) ? value.actions : []) {
    if (raw?.javascript || raw?.script || raw?.command) continue
    const id = String(raw?.id || '').trim().slice(0, 48), label = String(raw?.label || '').trim().slice(0, 40), prompt = String(raw?.prompt || '').trim().slice(0, 2000), key = String(raw?.key || '').trim().slice(0, 48)
    if (!id || !label || !prompt || RESERVED.has(key) || (key && keys.has(key.toLowerCase()))) continue
    if (key) keys.add(key.toLowerCase())
    actions.push({ id, label, prompt, key })
    if (actions.length >= 24) break
  }
  const templates = (Array.isArray(value.templates) ? value.templates : []).map(raw => ({ name: String(raw?.name || '').trim().slice(0, 60), prompt: String(raw?.prompt || '').trim().slice(0, 4000) })).filter(item => item.name && item.prompt).slice(0, 50)
  return { actions, templates }
}

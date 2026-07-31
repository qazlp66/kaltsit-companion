export const REALITY_CAPABILITIES = Object.freeze(['calendar', 'weather', 'activity', 'screen', 'tasks', 'media'])
const MODES = Object.freeze(['always', 'once', 'denied'])
const mode = value => MODES.includes(value) ? value : 'denied'

export function normalizeRealityLinkPermissions(input = {}) {
  const result = Object.fromEntries(REALITY_CAPABILITIES.map(capability => [capability, mode(input[capability])]))
  result.blockedApps = [...new Set((Array.isArray(input.blockedApps) ? input.blockedApps : []).map(item => String(item || '').trim().slice(0, 120)).filter(Boolean))].slice(0, 100)
  result.accessLog = (Array.isArray(input.accessLog) ? input.accessLog : []).slice(-50).map(item => ({ capability: REALITY_CAPABILITIES.includes(item?.capability) ? item.capability : 'activity', reason: String(item?.reason || '').slice(0, 240), at: new Date(item?.at || Date.now()).toISOString() }))
  return result
}

export function decideRealityLink(input, request = {}) {
  const permissions = normalizeRealityLinkPermissions(input)
  const capability = REALITY_CAPABILITIES.includes(request.capability) ? request.capability : null
  if (!capability) return { allowed: false, consumeOnce: false, fallback: 'local-simulation', reason: 'unknown-capability' }
  const appName = String(request.appName || '').toLowerCase()
  if (appName && permissions.blockedApps.some(blocked => appName.includes(blocked.toLowerCase()))) return { allowed: false, consumeOnce: false, fallback: 'local-simulation', reason: 'blocked-app' }
  if (request.available === false) return { allowed: false, consumeOnce: false, fallback: 'local-simulation', reason: 'unavailable' }
  if (permissions[capability] === 'denied') return { allowed: false, consumeOnce: false, fallback: 'local-simulation', reason: 'not-authorized' }
  return { allowed: true, consumeOnce: permissions[capability] === 'once', fallback: null, reason: 'authorized' }
}

export function recordRealityAccess(input, access = {}) {
  const permissions = normalizeRealityLinkPermissions(input)
  const capability = REALITY_CAPABILITIES.includes(access.capability) ? access.capability : 'activity'
  permissions.accessLog.push({ capability, reason: String(access.reason || '').slice(0, 240), at: new Date(access.at || Date.now()).toISOString() })
  permissions.accessLog = permissions.accessLog.slice(-50)
  if (permissions[capability] === 'once') permissions[capability] = 'denied'
  return permissions
}

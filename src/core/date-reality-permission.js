import { decideRealityLink } from './reality-link-permissions.js'

export function resolveDateRealityPermission(permissions = {}) {
  for (const capability of ['calendar', 'weather']) {
    const decision = decideRealityLink(permissions, { capability })
    if (decision.allowed) return { permission: decision.consumeOnce ? 'once' : 'allowed', capability, consumeOnce: decision.consumeOnce }
  }
  return { permission: 'denied', capability: null, consumeOnce: false }
}

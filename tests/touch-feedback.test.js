import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveTouchFeedback } from '../src/core/touch-feedback.js'

test('touch feedback changes by zone, stage and repeated count', () => {
  const unfamiliar = resolveTouchFeedback({ zone: 'head', stage: 'familiar', touchCount: 1, scope: 'daily', emotion: { security: 50 } })
  assert.equal(unfamiliar.reaction, 'surprised')
  assert.match(unfamiliar.dialogue, /做什么|突然/)
  const partner = resolveTouchFeedback({ zone: 'hand', stage: 'partners', touchCount: 2, scope: 'daily', emotion: { security: 70 } })
  assert.equal(partner.reaction, 'reciprocal')
  assert.ok(partner.emotionDelta.security > 0)
  const repeated = resolveTouchFeedback({ zone: 'head', stage: 'partners', touchCount: 4, scope: 'daily', emotion: { security: 70 } })
  assert.equal(repeated.cooldownLimited, true)
})

test('intimate touch is rejected outside RP-private scope and never leaks adult state', () => {
  assert.deepEqual(resolveTouchFeedback({ zone: 'intimate', stage: 'deep-bond', touchCount: 1, scope: 'daily' }), { accepted: false, reason: 'rp-private-only' })
  assert.equal(resolveTouchFeedback({ zone: 'intimate', stage: 'partners', touchCount: 1, scope: 'rp-private' }).accepted, true)
})

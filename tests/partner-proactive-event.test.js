import test from 'node:test'
import assert from 'node:assert/strict'
import { partnerProactiveKey, normalizePartnerProactiveEvent } from '../src/core/partner-proactive-event.js'

test('partner proactive event normalizes category, reason, strategy, action and response lifecycle', () => {
  const input = { id: 'p-1', category: 'daily', reason: 'morning', strategy: 'gentle', action: 'greet', opening: '早。', topic: '早餐', responseStatus: 'pending', followUpAt: '2026-07-26T12:00:00Z', recentCount: 2 }
  const original = structuredClone(input)
  const event = normalizePartnerProactiveEvent(input)
  assert.deepEqual(input, original)
  assert.equal(event.category, 'daily')
  assert.equal(event.recentCount, 2)
  assert.equal(partnerProactiveKey(event), partnerProactiveKey({ ...input, id: undefined }))
})

test('proactive event filters sensitive fields and bounds user-facing text', () => {
  const event = normalizePartnerProactiveEvent({ category: 'care', reason: 'fatigue', action: 'check-in', opening: 'x'.repeat(500), topic: 'y'.repeat(500), token: 'secret', metadata: { screenTitle: 'private', safe: 'ok' } })
  assert.equal(event.opening.length, 120)
  assert.equal(event.topic.length, 160)
  assert.deepEqual(event.metadata, { safe: 'ok' })
  assert.doesNotMatch(JSON.stringify(event), /secret|private/)
})

test('possessiveness does not enter cadence or dedupe calculation', () => {
  const base = { category: 'intimacy', reason: 'closeness', action: 'hug', topic: '一起休息' }
  assert.equal(partnerProactiveKey({ ...base, possessiveness: 0 }), partnerProactiveKey({ ...base, possessiveness: 100 }))
})

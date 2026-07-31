import test from 'node:test'
import assert from 'node:assert/strict'
import { anniversaryCandidate, shouldRecallAnniversary } from '../src/core/anniversary-policy.js'

test('anniversary candidates support relationship, first voice/date, user dates and shared milestones', () => {
  for (const type of ['relationship', 'first-voice', 'first-date', 'user-date', 'shared-milestone']) {
    const value = anniversaryCandidate({ id: `e-${type}`, type, title: type, occurredAt: '2026-07-26T12:00:00Z' })
    assert.equal(value.sourceEventId, `e-${type}`)
  }
})

test('same event does not create duplicate and reminders can be disabled without deleting source', () => {
  assert.equal(anniversaryCandidate({ id: 'e-1', type: 'first-date', title: '第一次约会', occurredAt: '2026-07-26T12:00:00Z' }, { existingSourceEventIds: ['e-1'] }), null)
  const anniversary = anniversaryCandidate({ id: 'e-2', type: 'first-date', title: '第一次约会', occurredAt: '2026-07-26T12:00:00Z' })
  assert.equal(shouldRecallAnniversary({ ...anniversary, reminderEnabled: false }, { proactiveEnabled: true }), false)
  assert.equal(anniversary.sourceEventId, 'e-2')
})

test('recall obeys proactive switch and cooldown', () => {
  const item = { reminderEnabled: true, lastRecalledAt: '2026-07-26T10:00:00Z' }
  assert.equal(shouldRecallAnniversary(item, { proactiveEnabled: false, now: '2026-07-30T10:00:00Z' }), false)
  assert.equal(shouldRecallAnniversary(item, { proactiveEnabled: true, now: '2026-07-26T12:00:00Z', cooldownHours: 24 }), false)
  assert.equal(shouldRecallAnniversary(item, { proactiveEnabled: true, now: '2026-07-28T12:00:00Z', cooldownHours: 24 }), true)
  assert.equal(shouldRecallAnniversary({ ...item, date: '2025-07-26', lastRecalledAt: null }, { proactiveEnabled: true, now: '2026-07-25T12:00:00Z' }), false)
  assert.equal(shouldRecallAnniversary({ ...item, date: '2025-07-26', lastRecalledAt: null }, { proactiveEnabled: true, now: '2026-07-26T12:00:00Z' }), true)
})

test('main proactive scheduler integrates anniversary recall and independent return gifts', async () => {
  const { readFile } = await import('node:fs/promises')
  const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  assert.match(main, /shouldRecallAnniversary/)
  assert.match(main, /chooseReturnGift/)
  assert.match(main, /partner\.anniversary/)
  assert.match(main, /partner\.return-gift/)
})

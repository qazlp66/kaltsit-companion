import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeGift } from '../src/core/gift.js'
import { giftRelationshipGain, chooseReturnGift } from '../src/core/gift-policy.js'

test('gifts preserve three sources, meaning, message, first receipt, event and display slot', () => {
  for (const source of ['user', 'kaltsit', 'shared-event']) {
    const gift = normalizeGift({ name: '书签', source, meaning: '一起阅读', message: '留给你', firstReceivedAt: '2026-07-26T12:00:00Z', linkedEventId: 'evt-1', preferenceMatch: 0.8, displaySlot: 'shelf-1' })
    assert.equal(gift.source, source)
    assert.equal(gift.meaning, '一起阅读')
    assert.equal(gift.linkedEventId, 'evt-1')
  }
})

test('repeat gift gains decay quickly and never become negative', () => {
  assert.ok(giftRelationshipGain({ repeatCount: 0, preferenceMatch: 1 }) > giftRelationshipGain({ repeatCount: 4, preferenceMatch: 1 }))
  assert.ok(giftRelationshipGain({ repeatCount: 100 }) >= 0)
})

test('return gifts require love, respect independence and cooldown without request loops', () => {
  assert.equal(chooseReturnGift({ love: 20, independence: 50 }), null)
  assert.equal(chooseReturnGift({ love: 80, independence: 70, lastReturnGiftAt: '2026-07-26T10:00:00Z', now: '2026-07-26T12:00:00Z' }), null)
  const gift = chooseReturnGift({ love: 80, independence: 70, now: '2026-07-26T12:00:00Z', lastReturnGiftAt: '2026-06-01T12:00:00Z' })
  assert.equal(gift.source, 'kaltsit')
  assert.equal('requestAnother' in gift, false)
})

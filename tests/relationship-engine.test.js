import test from 'node:test'
import assert from 'node:assert/strict'
import { applyRelationshipEvent } from '../src/core/relationship-engine.js'
import { normalizeRelationshipState } from '../src/core/relationship-state.js'

const event = (type, metadata = {}) => ({ id: `${type}-${metadata.index || 1}`, type, source: 'user', scope: 'global', timestamp: '2026-07-26T12:00:00Z', metadata })

test('verified positive events use rule deltas and ignore model supplied values', () => {
  const base = normalizeRelationshipState({ affection: 20, love: 10, security: 50 })
  for (const type of ['care.received', 'task.completed', 'date.completed', 'gift.received', 'promise.kept', 'conflict.repaired']) {
    const result = applyRelationshipEvent(base, event(type, { love: 100, delta: { love: 100 } }), { fluctuationMode: 'gentle-fluctuation' })
    assert.ok(result.state.affection >= base.affection, type)
    assert.ok(result.state.love - base.love < 10, type)
    assert.equal(result.accepted, true)
  }
})

test('fluctuation modes handle explicit conflict while growth-only never lowers relationship', () => {
  const base = normalizeRelationshipState({ affection: 70, love: 65, dependency: 50, security: 60, boundary: 70, keyEventCount: 2 })
  const conflict = event('conflict.explicit')
  const growth = applyRelationshipEvent(base, conflict, { fluctuationMode: 'growth-only' }).state
  const gentle = applyRelationshipEvent(base, conflict, { fluctuationMode: 'gentle-fluctuation' }).state
  const realistic = applyRelationshipEvent(base, conflict, { fluctuationMode: 'realistic' }).state
  assert.equal(growth.affection, base.affection)
  assert.ok(gentle.affection < base.affection)
  assert.ok(realistic.affection < gentle.affection)
  assert.ok(realistic.love <= gentle.love)
})

test('offline, refusal, closing, no response and adult mode off never lower relationship in any mode', () => {
  const base = normalizeRelationshipState({ affection: 70, love: 65, dependency: 60, desire: 80, possessiveness: 60, security: 60, boundary: 70, keyEventCount: 2 })
  const protectedTypes = ['offline', 'no-response', 'app.closed', 'interaction.refused', 'intimacy.refused', 'adult-mode.off']
  for (const mode of ['growth-only', 'gentle-fluctuation', 'realistic']) {
    for (const type of protectedTypes) {
      const next = applyRelationshipEvent(base, event(type), { fluctuationMode: mode }).state
      for (const key of ['affection', 'love', 'dependency', 'desire', 'possessiveness', 'security', 'boundary']) assert.ok(next[key] >= base[key], `${mode}:${type}:${key}`)
    }
  }
})

test('same-day repeated touch and gift gains diminish without becoming negative', () => {
  const base = normalizeRelationshipState({ affection: 20, love: 10 })
  const first = applyRelationshipEvent(base, event('gift.received'), { recentSameTypeCount: 0 })
  const repeated = applyRelationshipEvent(base, event('gift.received', { index: 2 }), { recentSameTypeCount: 5 })
  assert.ok(first.change.affection > repeated.change.affection)
  assert.ok(repeated.change.affection >= 0)
})

test('derived relationship-stage bookkeeping does not recursively promote itself', () => {
  const base = normalizeRelationshipState({ affection: 70, love: 60, security: 50, boundary: 70, keyEventCount: 0 })
  const result = applyRelationshipEvent(base, { id: 'stage-1', type: 'relationship.stage', source: 'rule', scope: 'global', timestamp: '2026-07-26T12:00:00Z' })
  assert.equal(result.state.keyEventCount, 0)
  assert.equal(result.state.stage, base.stage)
})

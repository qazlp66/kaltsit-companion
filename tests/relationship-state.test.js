import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeRelationshipState, relationshipStateView } from '../src/core/relationship-state.js'

test('relationship state clamps all dimensions and derives a multi-factor stage without mutating input', () => {
  const input = { affection: 120, love: 70, dependency: -4, desire: 44, possessiveness: 33, security: 62, boundary: 58, keyEventCount: 2 }
  const original = structuredClone(input)
  const state = normalizeRelationshipState(input)
  assert.deepEqual(input, original)
  assert.deepEqual({ affection: state.affection, love: state.love, dependency: state.dependency }, { affection: 100, love: 70, dependency: 0 })
  assert.equal(state.stage, 'partners')
  assert.equal(state.boundary, 58)
})

test('relationship stages cannot be promoted by a caller supplied label or a single high value', () => {
  assert.equal(normalizeRelationshipState({ stage: 'deep-bond', affection: 100, love: 0 }).stage, 'familiar')
  assert.equal(normalizeRelationshipState({ affection: 90, love: 86, security: 82, boundary: 70, keyEventCount: 5 }).stage, 'deep-bond')
})

test('task relationship view excludes desire, adult possessiveness and private RP state by default', () => {
  const state = normalizeRelationshipState({ affection: 70, love: 60, desire: 90, possessiveness: 80, adult: { preferences: 'private' } })
  const task = relationshipStateView(state, { scope: 'task', crossMode: 'isolated' })
  assert.equal('desire' in task, false)
  assert.equal('possessiveness' in task, false)
  assert.equal('adult' in task, false)
  const rp = relationshipStateView(state, { scope: 'rp', crossMode: 'isolated' })
  assert.equal(rp.desire, 90)
  assert.equal(rp.possessiveness, 80)
})

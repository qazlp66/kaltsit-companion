import test from 'node:test'
import assert from 'node:assert/strict'
import { migrateLegacyTrust, normalizeBondState, bondStage } from '../src/core/bond-state.js'

test('legacy percentage migrates once to 1000-point trust', () => {
  const migrated = migrateLegacyTrust('24')
  assert.equal(migrated.version, 2)
  assert.equal(migrated.trust, 240)
  assert.equal(normalizeBondState(migrated).trust, 240)
})

test('trust and vitals are clamped to safe bounds', () => {
  const state = normalizeBondState({ version: 2, trust: 5000, mood: -4, energy: 120 })
  assert.equal(state.trust, 1000)
  assert.equal(state.mood, 0)
  assert.equal(state.energy, 100)
})

test('bond stages change on exact milestone boundaries', () => {
  assert.equal(bondStage(549).id, 'familiar')
  assert.equal(bondStage(550).id, 'relaxed')
  assert.equal(bondStage(800).id, 'close')
  assert.equal(bondStage(1000).id, 'bonded')
})

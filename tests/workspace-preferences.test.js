import test from 'node:test'
import assert from 'node:assert/strict'
import { PARAMETER_PROFILES, RP_MODELS, normalizeWorkspacePreferences } from '../src/core/workspace-preferences.js'

test('workspace preferences expose safe defaults and exact model allowlists', () => {
  assert.deepEqual(PARAMETER_PROFILES, ['creative', 'balanced', 'precise', 'nsfw_raw'])
  assert.deepEqual(RP_MODELS, ['MiniMax-M2.7', 'gpt-5.5', 'gpt-5.6-sol'])
  const value = normalizeWorkspacePreferences()
  assert.equal(value.version, 1)
  assert.equal(value.layout.leftWidth, 260)
  assert.equal(value.layout.rightWidth, 320)
  assert.equal(value.routing.taskRoute, 'hermes-agent')
  assert.equal(value.rp.model, 'MiniMax-M2.7')
  assert.equal(value.rp.parameter_profile, 'balanced')
  assert.deepEqual(value.rp.worldbook_presets, [])
})

test('workspace preferences clamp ranges, reject unknown choices and omit unknown fields', () => {
  const input = {
    secret: 'must-not-survive',
    layout: { leftWidth: -1, rightWidth: 9000, density: 'unknown', extra: true },
    routing: { voiceRoute: 'dangerous' },
    voice: { silenceMs: 5, speed: 9 },
    rp: { model: 'evil-model', parameter_profile: 'raw', worldbook_presets: ['a', 'a', '', 'b'] }
  }
  const original = structuredClone(input)
  const value = normalizeWorkspacePreferences(input)
  assert.deepEqual(input, original)
  assert.equal(value.layout.leftWidth, 180)
  assert.equal(value.layout.rightWidth, 520)
  assert.equal(value.layout.density, 'standard')
  assert.equal(value.routing.voiceRoute, 'auto')
  assert.equal(value.voice.silenceMs, 300)
  assert.equal(value.voice.speed, 1.2)
  assert.equal(value.rp.model, 'MiniMax-M2.7')
  assert.equal(value.rp.parameter_profile, 'balanced')
  assert.deepEqual(value.rp.worldbook_presets, ['a', 'b'])
  assert.equal('secret' in value, false)
  assert.equal('extra' in value.layout, false)
})

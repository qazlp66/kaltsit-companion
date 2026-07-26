import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeConfigPresets, normalizeRpSettings } from '../src/core/rp-preset-merge.js'

test('legacy worldbook_preset migrates to worldbook_presets and is not written back', () => {
  const value = normalizeRpSettings({ worldbook_preset: 'medical', model: 'gpt-5.5' })
  assert.deepEqual(value.worldbook_presets, ['medical'])
  assert.equal('worldbook_preset' in value, false)
  assert.equal(value.model, 'gpt-5.5')
})

test('new multi-worldbook field wins and deduplicates', () => {
  const value = normalizeRpSettings({ worldbook_preset: 'old', worldbook_presets: ['a', 'b', 'a'] })
  assert.deepEqual(value.worldbook_presets, ['a', 'b'])
})

test('ordered config presets merge proactivity max, worldbooks unique, and later defined narrative/model/params win', () => {
  const merged = mergeConfigPresets([
    { proactivity: 2, worldbook_presets: ['a', 'b'], narrative: 'first', model: 'MiniMax-M2.7', parameter_profile: 'creative' },
    { proactivity: 5, worldbook_preset: 'c', narrative: undefined, model: 'gpt-5.5' },
    { proactivity: 3, worldbook_presets: ['b', 'd'], narrative: 'last', parameter_profile: 'precise' }
  ])
  assert.equal(merged.proactivity, 5)
  assert.deepEqual(merged.worldbook_presets, ['a', 'b', 'c', 'd'])
  assert.equal(merged.narrative, 'last')
  assert.equal(merged.model, 'gpt-5.5')
  assert.equal(merged.parameter_profile, 'precise')
})

test('invalid model and parameter profile fall back to allowlisted defaults', () => {
  const value = normalizeRpSettings({ model: 'arbitrary', parameter_profile: 'unsafe' })
  assert.equal(value.model, 'MiniMax-M2.7')
  assert.equal(value.parameter_profile, 'balanced')
})

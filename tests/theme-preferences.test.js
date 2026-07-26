import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeThemePreferences } from '../src/core/theme-preferences.js'

test('theme preferences accept safe colors and clamp visual ranges', () => {
  const value = normalizeThemePreferences({ accent: '#112233', opacity: 2, blur: -2, fontScale: 5, motion: 'low' })
  assert.deepEqual(value, { accent: '#112233', opacity: 0.98, blur: 0, fontScale: 1.4, motion: 'low', backgroundAsset: '' })
})

test('theme preferences reject arbitrary URLs and invalid values', () => {
  const value = normalizeThemePreferences({ accent: 'red', backgroundAsset: 'file:///secret', motion: 'wild' })
  assert.equal(value.accent, '#b7d532')
  assert.equal(value.backgroundAsset, '')
  assert.equal(value.motion, 'full')
})

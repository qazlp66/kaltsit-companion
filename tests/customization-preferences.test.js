import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizePrivacyPreferences, normalizeShortcutPreferences } from '../src/core/customization-preferences.js'

test('privacy preferences keep screenshot retention off and normalize blocked apps', () => {
  assert.deepEqual(normalizePrivacyPreferences({ saveScreenshots: true, autoRemember: 1, blockedApps: ['Password Manager', '', 'password manager'], denyPatterns: ['token', ''] }), {
    autoRemember: true, saveScreenshots: false, blockedApps: ['Password Manager'], denyPatterns: ['token']
  })
})

test('shortcut preferences reject scripts, reserved keys and duplicate bindings', () => {
  const value = normalizeShortcutPreferences({ actions: [
    { id: 'a', label: '运行', prompt: '检查状态', key: 'Ctrl+R' },
    { id: 'b', label: '脚本', javascript: 'alert(1)', key: 'Ctrl+R' },
    { id: 'c', label: '关闭', prompt: 'x', key: 'Alt+F4' }
  ], templates: [{ name: '总结', prompt: '请总结' }] })
  assert.deepEqual(value.actions, [{ id: 'a', label: '运行', prompt: '检查状态', key: 'Ctrl+R' }])
  assert.deepEqual(value.templates, [{ name: '总结', prompt: '请总结' }])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveDateRealityPermission } from '../src/core/date-reality-permission.js'

test('reality-assisted dates select an explicitly allowed coordination capability', () => {
  assert.deepEqual(resolveDateRealityPermission({ calendar: 'always', weather: 'denied' }), { permission: 'allowed', capability: 'calendar', consumeOnce: false })
  assert.deepEqual(resolveDateRealityPermission({ calendar: 'denied', weather: 'once' }), { permission: 'once', capability: 'weather', consumeOnce: true })
})

test('reality-assisted dates remain denied without explicit calendar or weather permission', () => {
  assert.deepEqual(resolveDateRealityPermission({ calendar: 'denied', weather: 'denied' }), { permission: 'denied', capability: null, consumeOnce: false })
})

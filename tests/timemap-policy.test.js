import test from 'node:test'
import assert from 'node:assert/strict'
import { findDueTimemapEntry, shouldAutoScreenGlance } from '../src/core/proactive-policy.js'

test('timemap fires daily entry at the right time and skips already-fired', () => {
  const now = new Date('2026-07-23T14:03:00').toISOString()
  const entries = [
    { id: 'water', title: '喝水提醒', type: 'daily', time: '14:00', message: '该喝水了。', enabled: true, lastFiredDay: '' }
  ]
  const due = findDueTimemapEntry({ now, entries })
  assert.equal(due.id, 'water')
  const dayKey = '2026-07-23'
  entries[0].lastFiredDay = dayKey
  const notDue = findDueTimemapEntry({ now, entries })
  assert.equal(notDue, null)
})

test('timemap skips disabled entries and out-of-window times', () => {
  const now = new Date('2026-07-23T10:00:00').toISOString()
  const entries = [
    { id: 'disabled', title: 'disabled', type: 'daily', time: '10:00', enabled: false, lastFiredDay: '' },
    { id: 'future', title: 'future', type: 'daily', time: '15:00', enabled: true, lastFiredDay: '' }
  ]
  assert.equal(findDueTimemapEntry({ now, entries }), null)
})

test('auto screen glance respects interval and quiet hours', () => {
  const day = new Date('2026-07-23T14:00:00+08:00').toISOString()
  assert.ok(shouldAutoScreenGlance({ now: day, idleSeconds: 10, lastGlanceAt: null, timezoneOffsetMinutes: 480 }))
  const recent = new Date('2026-07-23T13:58:00+08:00').toISOString()
  assert.equal(shouldAutoScreenGlance({ now: day, idleSeconds: 10, lastGlanceAt: recent, timezoneOffsetMinutes: 480 }), null)
  const night = new Date('2026-07-23T23:30:00+08:00').toISOString()
  assert.equal(shouldAutoScreenGlance({ now: night, idleSeconds: 10, lastGlanceAt: null, timezoneOffsetMinutes: 480 }), null)
  assert.equal(shouldAutoScreenGlance({ now: day, idleSeconds: 600, lastGlanceAt: null, timezoneOffsetMinutes: 480 }), null)
})

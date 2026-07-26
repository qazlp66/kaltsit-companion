import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseProactiveAction } from '../src/core/proactive-policy.js'

const base = {
  now: '2026-07-23T14:00:00.000Z',
  lastUserActivityAt: '2026-07-23T12:00:00.000Z',
  lastProactiveAt: '2026-07-23T10:00:00.000Z',
  dailyCount: 1,
  timezoneOffsetMinutes: 0
}

test('proactive policy respects quiet hours and recent user activity', () => {
  assert.equal(chooseProactiveAction({ ...base, now: '2026-07-23T23:30:00.000Z' }), null)
  assert.equal(chooseProactiveAction({ ...base, lastUserActivityAt: '2026-07-23T13:50:00.000Z' }), null)
})

test('proactive policy enforces cooldown and daily cap', () => {
  assert.equal(chooseProactiveAction({ ...base, lastProactiveAt: '2026-07-23T13:10:00.000Z' }), null)
  assert.equal(chooseProactiveAction({ ...base, dailyCount: 6 }), null)
})

test('proactive policy chooses a bounded contextual action', () => {
  const action = chooseProactiveAction(base)
  assert.deepEqual(action, {
    type: 'wellbeing.break',
    priority: 'low',
    message: '已经持续一段时间了。起来活动一下，补充水分。'
  })
})

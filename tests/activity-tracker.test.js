import test from 'node:test'
import assert from 'node:assert/strict'

// Test classifyApp indirectly by importing the module and checking exports
// Since classifyApp is not exported, we test ActivityTracker behavior
import { ActivityTracker } from '../src/main/activity-tracker.js'

test('activity tracker starts and stops without error', () => {
  const tracker = new ActivityTracker({ root: '.', intervalMs: 999_999 })
  tracker.start(() => {})
  tracker.stop()
  assert.equal(tracker.timer, 0)
})

test('activity tracker returns idle status when not started', () => {
  const tracker = new ActivityTracker({ root: '.', intervalMs: 999_999 })
  const status = tracker.getStatus()
  assert.equal(status.label, '未知')
  assert.equal(status.tier, 'idle')
})

test('activity tracker history starts empty', () => {
  const tracker = new ActivityTracker({ root: '.', intervalMs: 999_999 })
  assert.deepEqual(tracker.getHistory(), [])
})

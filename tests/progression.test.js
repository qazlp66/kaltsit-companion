import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultBondState } from '../src/core/bond-state.js'
import { applyBondAction } from '../src/core/progression.js'

test('first touch grants daily bonus then normal touch points', () => {
  const first = applyBondAction(defaultBondState(), 'touch', '2026-07-23')
  assert.equal(first.gained, 7)
  assert.equal(first.state.trust, 7)
  const second = applyBondAction(first.state, 'touch', '2026-07-23')
  assert.equal(second.gained, 2)
  assert.equal(second.state.trust, 9)
})

test('daily touch gain stops at thirty points excluding first bonus', () => {
  let state = defaultBondState()
  let result
  for (let i = 0; i < 16; i += 1) {
    result = applyBondAction(state, 'touch', '2026-07-23')
    state = result.state
  }
  assert.equal(state.daily.touchPoints, 30)
  assert.equal(state.trust, 35)
  assert.equal(result.gained, 0)
})

test('feed and completed-task rewards enforce daily caps', () => {
  let state = defaultBondState()
  for (let i = 0; i < 5; i += 1) state = applyBondAction(state, 'feed', '2026-07-23').state
  for (let i = 0; i < 7; i += 1) state = applyBondAction(state, 'task', '2026-07-23').state
  assert.equal(state.daily.feedCount, 3)
  assert.equal(state.daily.taskCount, 5)
  assert.equal(state.trust, 5 + 45 + 25)
})

test('new local date resets daily counters', () => {
  const first = applyBondAction(defaultBondState(), 'feed', '2026-07-23')
  const nextDay = applyBondAction(first.state, 'feed', '2026-07-24')
  assert.equal(nextDay.state.daily.feedCount, 1)
  assert.equal(nextDay.state.daily.date, '2026-07-24')
})

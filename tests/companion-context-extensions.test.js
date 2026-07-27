import test from 'node:test'
import assert from 'node:assert/strict'
import { getTimeContext } from '../src/core/time-context.js'
import { getSeasonalContext } from '../src/core/seasonal-context.js'
import { chooseIdleBehavior } from '../src/core/idle-behavior.js'

test('local time context follows the seven approved periods and deep night capability', () => {
  assert.equal(getTimeContext(new Date('2026-07-27T05:30:00')).timeOfDay, 'dawn')
  assert.equal(getTimeContext(new Date('2026-07-27T08:00:00')).recommendedActivity, 'working')
  assert.equal(getTimeContext(new Date('2026-07-27T12:00:00')).timeOfDay, 'noon')
  assert.equal(getTimeContext(new Date('2026-07-27T15:00:00')).timeOfDay, 'afternoon')
  assert.equal(getTimeContext(new Date('2026-07-27T18:00:00')).timeOfDay, 'evening')
  assert.equal(getTimeContext(new Date('2026-07-27T21:00:00')).intimacyAllowed, true)
  assert.deepEqual(getTimeContext(new Date('2026-07-27T02:00:00')).availableDateScenes, ['insomnia-talk', 'nightmare-comfort', 'quiet-company'])
})

test('season context uses northern solstice boundaries and deterministic festivals', () => {
  assert.equal(getSeasonalContext(new Date('2026-03-20T12:00:00')).season, 'winter')
  assert.equal(getSeasonalContext(new Date('2026-03-21T12:00:00')).season, 'spring')
  assert.equal(getSeasonalContext(new Date('2026-06-21T12:00:00')).season, 'summer')
  assert.equal(getSeasonalContext(new Date('2026-09-23T12:00:00')).season, 'autumn')
  assert.equal(getSeasonalContext(new Date('2026-12-25T12:00:00')).festival.id, 'christmas')
  assert.ok(getSeasonalContext(new Date('2026-07-27T12:00:00')).dateScenes.length > 0)
})

test('idle behavior is deterministic from emotion, activity and time rather than random UI drift', () => {
  assert.equal(chooseIdleBehavior({ emotion: { fatigue: 80 }, timeContext: { timeOfDay: 'night' } }).id, 'dozing')
  assert.equal(chooseIdleBehavior({ emotion: { valence: 80, fatigue: 10 }, timeContext: { timeOfDay: 'night' } }).id, 'humming')
  assert.equal(chooseIdleBehavior({ emotion: { arousal: 20, fatigue: 10 }, timeContext: { timeOfDay: 'afternoon' }, life: { activity: 'reading' } }).id, 'reading')
  assert.equal(chooseIdleBehavior({ emotion: { arousal: 50, fatigue: 10 }, timeContext: { timeOfDay: 'afternoon' }, life: { activity: 'organizing' } }).id, 'deskOrganize')
})

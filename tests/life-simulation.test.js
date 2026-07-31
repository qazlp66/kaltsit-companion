import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chooseLifeActivity, settleOfflineLife } from '../src/core/life-simulation.js'
import { LifeSimulationStore } from '../src/main/life-simulation-store.js'

test('life simulation chooses only bounded internal activities from time, energy, emotion, independence and plans', () => {
  const cases = [
    { now: '2026-07-26T10:00:00Z', energy: 80, independence: 80 },
    { now: '2026-07-26T14:00:00Z', energy: 60, independence: 50 },
    { now: '2026-07-26T23:00:00Z', energy: 20, independence: 50 },
    { now: '2026-07-26T18:00:00Z', energy: 50, independence: 90 },
    { now: '2026-07-26T18:00:00Z', energy: 50, independence: 20, sharedSchedules: [{ title: '听歌', status: 'planned' }] }
  ]
  const allowed = new Set(['working', 'reading', 'resting', 'organizing', 'solitude', 'waiting'])
  for (const input of cases) assert.ok(allowed.has(chooseLifeActivity(input).activity))
})

test('offline settlement creates limited fragments without external real-world actions', () => {
  const fragments = settleOfflineLife({ from: '2026-07-20T10:00:00Z', to: '2026-07-26T10:00:00Z', dailyLimit: 3, maxDays: 2, energy: 70 })
  assert.ok(fragments.length <= 6)
  assert.ok(fragments.every(fragment => fragment.simulated === true))
  assert.doesNotMatch(JSON.stringify(fragments), /访问了|联系了|到达|发送给|购买了/)
})

test('life state reserves room projection fields and persists by profile', async () => {
  const root = await mkdtemp(join(tmpdir(), 'life-sim-'))
  const a = new LifeSimulationStore(root, { profile: 'a' })
  const b = new LifeSimulationStore(root, { profile: 'b' })
  await a.save({ activity: 'reading', roomLocation: 'desk', activityPose: 'seated', ambientState: 'quiet' })
  const state = await a.load()
  assert.equal(state.roomLocation, 'desk')
  assert.equal(state.activityPose, 'seated')
  assert.equal(state.ambientState, 'quiet')
  assert.notEqual((await b.load()).roomLocation, 'desk')
})

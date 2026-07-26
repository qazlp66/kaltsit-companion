import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ProactiveStore } from '../src/main/proactive-store.js'

test('proactive state persists cooldown and learns activity hours', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-proactive-'))
  const file = join(dir, 'state.json')
  const store = new ProactiveStore(file)
  await store.recordActivity(new Date('2026-07-23T13:00:00'))
  await store.recordActivity(new Date('2026-07-23T13:30:00'))
  await store.recordPrompt(new Date('2026-07-23T14:00:00'))
  const restored = await new ProactiveStore(file).load()
  assert.equal(restored.activityHours[13], 2)
  assert.equal(restored.lastProactiveAt, new Date('2026-07-23T14:00:00').getTime())
  assert.equal(restored.dailyCount, 1)
})

test('daily prompt count resets across dates', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-proactive-'))
  const store = new ProactiveStore(join(dir, 'state.json'))
  await store.recordPrompt(new Date('2026-07-23T14:00:00Z'))
  await store.recordPrompt(new Date('2026-07-24T14:00:00Z'))
  assert.equal((await store.load()).dailyCount, 1)
})

test('proactive text and voice preferences persist independently', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-proactive-'))
  const file = join(dir, 'state.json')
  const store = new ProactiveStore(file)
  await store.setPreferences({ enabled: false, voice: true, cooldownMinutes: 30, dailyLimit: 8 })
  const restored = await new ProactiveStore(file).load()
  assert.deepEqual(restored.preferences, { enabled: false, voice: true, cooldownMinutes: 30, dailyLimit: 8 })
})

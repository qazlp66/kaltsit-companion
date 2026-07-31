import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BondStore } from '../src/main/bond-store.js'
import { TimemapStore } from '../src/main/timemap-store.js'
import { ProactiveStore } from '../src/main/proactive-store.js'
import { CompanionCoreStore } from '../src/main/companion-core-store.js'
import { migrateCompanionCore } from '../src/main/companion-core-migration.js'

test('migration imports legacy trust, mood, energy, activity and proactive counters once with backups', async () => {
  const root = await mkdtemp(join(tmpdir(), 'core-migrate-'))
  const bond = new BondStore(join(root, 'bond-state.json'))
  const timemap = new TimemapStore(join(root, 'timemap.json'))
  const proactive = new ProactiveStore(join(root, 'proactive.json'))
  await bond.save({ trust: 640, mood: 82, energy: 44 })
  await timemap.recordActivity(new Date('2026-07-26T13:00:00'))
  await proactive.recordActivity(new Date('2026-07-26T13:00:00'))
  await proactive.recordPrompt(new Date('2026-07-26T14:00:00'))
  const core = new CompanionCoreStore(root)
  const first = await migrateCompanionCore({ companionStore: core, bondStore: bond, timemapStore: timemap, proactiveStore: proactive, now: () => 1000 })
  assert.equal(first.migrated, true)
  const state = await core.load()
  assert.equal(state.relationship.affection, 64)
  assert.equal(state.emotion.valence, 82)
  assert.equal(state.emotion.fatigue, 56)
  assert.equal(state.proactive.activityHours[13], 2)
  assert.equal(state.proactive.dailyCount, 1)
  await access(`${bond.filePath}.pre-companion-core.bak`)
  const before = structuredClone(state)
  assert.equal((await migrateCompanionCore({ companionStore: core, bondStore: bond, timemapStore: timemap, proactiveStore: proactive })).migrated, false)
  assert.deepEqual(await core.load(), before)
})

test('migration is retryable and maps absolute legacy values instead of adding them twice', async () => {
  const root = await mkdtemp(join(tmpdir(), 'core-migrate-'))
  const bond = { filePath: join(root, 'missing.json'), load: async () => ({ trust: 500, mood: 70, energy: 80 }) }
  const timemap = { file: join(root, 'missing-time.json'), load: async () => ({ activityHours: Array(24).fill(0), dailyCount: 0 }) }
  const proactive = { file: join(root, 'missing-pro.json'), load: async () => ({ activityHours: Array(24).fill(0), dailyCount: 0 }) }
  const core = new CompanionCoreStore(root)
  await migrateCompanionCore({ companionStore: core, bondStore: bond, timemapStore: timemap, proactiveStore: proactive })
  const once = await core.load()
  once.migration.completedAt = null
  await core.replace(once)
  await migrateCompanionCore({ companionStore: core, bondStore: bond, timemapStore: timemap, proactiveStore: proactive })
  assert.equal((await core.load()).relationship.affection, 50)
})

test('legacy stores become compatibility projections when connected to companion core', async () => {
  const root = await mkdtemp(join(tmpdir(), 'core-adapter-'))
  const core = new CompanionCoreStore(root)
  await core.mutate(state => {
    state.relationship.affection = 73
    state.emotion.valence = 66
    state.emotion.fatigue = 28
    state.proactive.activityHours[9] = 4
  })
  const bond = new BondStore(join(root, 'bond.json'), { companionStore: core })
  const timemap = new TimemapStore(join(root, 'time.json'), { companionStore: core })
  const proactive = new ProactiveStore(join(root, 'pro.json'), { companionStore: core })
  assert.equal((await bond.load()).trust, 730)
  assert.equal((await timemap.load()).mood, 66)
  assert.equal((await timemap.load()).energy, 72)
  assert.equal((await proactive.load()).activityHours[9], 4)
  await bond.save({ trust: 10, mood: 10, energy: 10, counters: { touches: 2 } })
  assert.equal((await core.load()).relationship.affection, 73)
  assert.equal((await bond.load()).trust, 730)
})

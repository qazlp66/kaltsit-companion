import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CompanionCoreStore } from '../src/main/companion-core-store.js'

const care = index => ({ id: `care-${index}`, type: 'care.received', source: 'user', scope: 'global', timestamp: `2026-07-26T12:00:${String(index).padStart(2, '0')}Z` })

test('companion core defaults, atomically persists and isolates profiles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'companion-core-'))
  const a = new CompanionCoreStore(root, { profile: 'alpha' })
  const b = new CompanionCoreStore(root, { profile: 'beta' })
  assert.equal((await a.load()).relationship.stage, 'familiar')
  await a.applyEvent(care(1))
  assert.ok((await a.load()).relationship.affection > (await b.load()).relationship.affection)
  const raw = JSON.parse(await readFile(join(root, 'profiles', 'alpha', 'companion-core.json'), 'utf8'))
  assert.equal(raw.version, 1)
})

test('companion core backs up corruption, deduplicates events and bounds explainability log', async () => {
  const root = await mkdtemp(join(tmpdir(), 'companion-core-'))
  const file = join(root, 'profiles', 'default', 'companion-core.json')
  const store = new CompanionCoreStore(root, { maxEvents: 3, now: () => 123 })
  await store.applyEvent(care(1))
  const duplicate = await store.applyEvent(care(1))
  assert.equal(duplicate.duplicate, true)
  await store.applyEvent(care(2)); await store.applyEvent(care(3)); await store.applyEvent(care(4))
  assert.equal((await store.load()).events.length, 3)
  await writeFile(file, '{broken')
  assert.equal((await new CompanionCoreStore(root, { now: () => 123 }).load()).relationship.stage, 'familiar')
  assert.ok((await readdir(join(root, 'profiles', 'default'))).some(name => name.includes('corrupt-123')))
})

test('queued concurrent mutations do not overwrite and visible state is clone safe with task isolation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'companion-core-'))
  const store = new CompanionCoreStore(root)
  await Promise.all([store.applyEvent(care(1)), store.applyEvent(care(2)), store.applyEvent(care(3))])
  const raw = await store.load()
  assert.equal(raw.events.length, 3)
  const visible = await store.visibleState({ scope: 'task', detailed: true })
  assert.equal('desire' in visible.relationship, false)
  assert.equal('events' in visible, false)
  assert.doesNotThrow(() => structuredClone(visible))
})

test('event application reports a rule-derived relationship stage transition', async () => {
  const root = await mkdtemp(join(tmpdir(), 'companion-core-'))
  const store = new CompanionCoreStore(root)
  const state = await store.load()
  state.relationship = { ...state.relationship, affection: 24, love: 15 }
  await store.replace(state)
  const result = await store.applyEvent(care(9))
  assert.deepEqual(result.stageChange, { from: 'familiar', to: 'flirting' })
})

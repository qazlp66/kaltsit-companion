import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BondStore } from '../src/main/bond-store.js'

test('bond store persists normalized state atomically', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-bond-'))
  const store = new BondStore(join(dir, 'bond-state.json'))
  await store.save({ version: 2, trust: 320, mood: 88, energy: 66 })
  const loaded = await store.load()
  assert.equal(loaded.trust, 320)
  assert.equal(loaded.mood, 88)
  assert.equal(loaded.energy, 66)
  const raw = JSON.parse(await readFile(join(dir, 'bond-state.json'), 'utf8'))
  assert.equal(raw.version, 2)
})

test('bond store recovers safely from malformed json', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-bond-'))
  const file = join(dir, 'bond-state.json')
  await writeFile(file, '{broken')
  const store = new BondStore(file)
  const loaded = await store.load()
  assert.equal(loaded.trust, 0)
  assert.equal(loaded.version, 2)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TimemapStore } from '../src/main/timemap-store.js'

test('timemap store persists and retrieves entries', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'timemap-'))
  try {
    const store = new TimemapStore(join(dir, 'timemap.json'))
    await store.addEntry({ id: 'test1', title: '测试提醒', type: 'daily', time: '09:00', message: '起床' })
    const entries = await store.listEntries()
    assert.equal(entries.length, 1)
    assert.equal(entries[0].title, '测试提醒')
    await store.removeEntry('test1')
    assert.equal((await store.listEntries()).length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('timemap store tracks mood and energy changes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'timemap-mood-'))
  try {
    const store = new TimemapStore(join(dir, 'timemap.json'))
    await store.recordInteraction('touch')
    const state = await store.load()
    assert.ok(state.mood > 70)
    assert.equal(state.energy, 80)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('timemap store rejects invalid entries', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'timemap-invalid-'))
  try {
    const store = new TimemapStore(join(dir, 'timemap.json'))
    await store.addEntry({ title: 'no id' })
    assert.equal((await store.listEntries()).length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

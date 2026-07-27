import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SharedLifeStore } from '../src/main/shared-life-store.js'

test('shared life supports bounded CRUD with stable provenance fields', async () => {
  const root = await mkdtemp(join(tmpdir(), 'shared-life-'))
  const store = new SharedLifeStore(root, { maxItems: 2, now: () => new Date('2026-07-26T12:00:00Z') })
  const first = await store.create('openTopics', { title: '明天告诉我结果', sourceEventId: 'evt-1' })
  assert.ok(first.id)
  assert.equal(first.createdAt, '2026-07-26T12:00:00.000Z')
  assert.equal(first.sourceEventId, 'evt-1')
  const updated = await store.update('openTopics', first.id, { title: '结果已经出来' })
  assert.equal(updated.title, '结果已经出来')
  await store.create('openTopics', { title: '第二项' }); await store.create('openTopics', { title: '第三项' })
  assert.equal((await store.list('openTopics')).length, 2)
  assert.equal(await store.remove('openTopics', first.id), false)
})

test('shared life is profile isolated and backs up malformed data', async () => {
  const root = await mkdtemp(join(tmpdir(), 'shared-life-'))
  const a = new SharedLifeStore(root, { profile: 'a', now: () => 123 })
  const b = new SharedLifeStore(root, { profile: 'b' })
  await a.create('gifts', { name: '书签', meaning: '一起阅读' })
  assert.equal((await b.list('gifts')).length, 0)
  await writeFile(join(root, 'profiles', 'a', 'shared-life.json'), '{bad')
  assert.equal((await a.load()).version, 1)
  assert.ok((await readdir(join(root, 'profiles', 'a'))).some(name => name.includes('corrupt-123')))
})

test('deleting a shared event clears references across shared-life collections', async () => {
  const root = await mkdtemp(join(tmpdir(), 'shared-life-'))
  const store = new SharedLifeStore(root)
  const event = await store.create('events', { title: '第一次约会' })
  await store.create('gifts', { name: '纪念物', meaning: '约会', sourceEventId: event.id, linkedEventId: event.id })
  await store.create('anniversaries', { title: '约会纪念日', sourceEventId: event.id })
  assert.equal(await store.remove('events', event.id), true)
  assert.equal((await store.list('gifts'))[0].linkedEventId, null)
  assert.equal((await store.list('anniversaries'))[0].sourceEventId, null)
})

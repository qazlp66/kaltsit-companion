import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CompanionJournalStore } from '../src/main/companion-journal-store.js'
import { CompanionJournalService } from '../src/main/companion-journal-service.js'
import { readFile } from 'node:fs/promises'

test('journal store indexes entries atomically, limits each day and isolates profiles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const a = new CompanionJournalStore(root, { profile: 'a', dailyLimit: 2 })
  const b = new CompanionJournalStore(root, { profile: 'b' })
  await a.add({ title: '一', text: '记录一', createdAt: '2026-07-26T10:00:00Z' })
  await a.add({ title: '二', text: '记录二', createdAt: '2026-07-26T11:00:00Z' })
  await a.add({ title: '三', text: '记录三', createdAt: '2026-07-26T12:00:00Z' })
  assert.deepEqual((await a.list()).map(item => item.title), ['二', '三'])
  assert.equal((await b.list()).length, 0)
})

test('journal service keeps structured fallback when model is absent or fails and labels subjective simulation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root)
  const service = new CompanionJournalService({ store, generate: async () => { throw new Error('offline') } })
  const entry = await service.recordLifeFragment({ id: 'life-1', activity: 'reading', summary: '整理了一段内部记录', simulated: true })
  assert.match(entry.text, /模拟生活|主观记录/)
  assert.equal(entry.sourceFragmentId, 'life-1')
  assert.match(service.promptFor({ summary: '片段' }), /主观|不得冒充现实/)
})

test('deleting a source event removes journal references immediately', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root)
  await store.add({ title: '约会', text: '共同阅读', sourceEventId: 'evt-1' })
  await store.add({ title: '无关', text: '休息' })
  await store.removeBySourceEvent('evt-1')
  assert.deepEqual((await store.list()).map(item => item.title), ['无关'])
})

test('main journal integration uses the agent when available and retains service fallback', async () => {
  const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  assert.match(main, /CompanionJournalService\(\{[\s\S]{0,300}generate:[\s\S]{0,300}agentClient\.chat/)
})

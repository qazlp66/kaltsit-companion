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

test('journal service keeps typed structured fallback when model generation fails', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root)
  const service = new CompanionJournalService({ store, generate: async () => { throw new Error('offline') } })
  const entry = await service.triggerJournalWrite({ type: 'fragment', promptContext: '整理了一段内部记录', sourceRefs: ['life-1'] }, { companionState: {}, now: new Date('2026-07-26T10:00:00Z') })
  assert.match(entry.text, /记录|观察/)
  assert.deepEqual(entry.sourceRefs, ['life-1'])
  assert.equal(entry.simulated, true)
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

test('journal store upgrades legacy entries and supports type filtering plus recall marking', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root, { direct: true })
  await store.add({ id: 'legacy', title: '旧记录', text: '内容', createdAt: '2026-07-27T10:00:00Z' })
  await store.add({ id: 'night', title: '夜间', text: '内容', type: 'night-review', sourceRefs: ['evt-1'], createdAt: '2026-07-28T10:00:00Z' })
  const legacy = (await store.list()).find(item => item.id === 'legacy')
  assert.equal(legacy.type, 'fragment')
  assert.deepEqual(legacy.moodSnapshot, { valence: 0, arousal: 0, security: 0, fatigue: 0 })
  assert.equal(legacy.recalled, false)
  assert.deepEqual((await store.listByType('night-review')).map(item => item.id), ['night'])
  assert.equal((await store.markRecalled('night')).recalled, true)
})

test('journal service writes a typed trigger with snapshots using the specialized prompt', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root)
  let prompt = ''
  const service = new CompanionJournalService({ store, generate: async value => { prompt = value; return '记录。值得注意的是，我仍在观察这段变化。' } })
  const entry = await service.triggerJournalWrite({
    type: 'milestone-mark', promptContext: '关系阶段发生变化', sourceRefs: ['evt-stage']
  }, {
    companionState: { relationship: { stage: 'partners' }, emotion: { valence: 72, arousal: 45, security: 70, fatigue: 20 } },
    now: new Date('2026-07-27T23:00:00+08:00')
  })
  assert.equal(entry.type, 'milestone-mark')
  assert.equal(entry.stageSnapshot, 'partners')
  assert.deepEqual(entry.sourceRefs, ['evt-stage'])
  assert.match(prompt, /你是凯尔希/)
  assert.match(prompt, /关系里程碑/)
})

test('ordinary journal listings exclude RP-private entries unless explicitly requested', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root, { direct: true })
  await store.add({ id: 'daily', title: '日常', text: '普通日记', journalScope: 'daily' })
  await store.add({ id: 'rp', title: '私密', text: 'RP 私有日记', journalScope: 'rp-private' })
  assert.deepEqual((await store.list()).map(item => item.id), ['daily'])
  assert.deepEqual((await store.list({ scope: 'rp-private' })).map(item => item.id), ['rp'])
  assert.deepEqual((await store.list({ scope: 'all' })).map(item => item.id).sort(), ['daily', 'rp'])
})

test('dream journals retain their dedicated type so the daily cap can prevent duplicate dreams', async () => {
  const root = await mkdtemp(join(tmpdir(), 'journal-'))
  const store = new CompanionJournalStore(root, { direct: true })
  const service = new CompanionJournalService({ store })
  const entry = await service.triggerJournalWrite({ type: 'dream-journal', promptContext: '梦到了共同阅读。', sourceRefs: ['evt-read'] }, { companionState: {}, now: new Date('2026-07-27T08:00:00+08:00'), allowGeneration: false })
  assert.equal(entry.type, 'dream-journal')
  assert.deepEqual((await store.listByType('dream-journal')).map(item => item.id), [entry.id])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MemoryStore } from '../src/main/memory-store.js'
import { chooseRandomEvent } from '../src/core/random-events.js'
import { detectMilestones } from '../src/core/milestones.js'

test('memory importance controls expiry and retrieval ranking and can be reinforced', async () => {
  const root = await mkdtemp(join(tmpdir(), 'memory-importance-'))
  const store = new MemoryStore(join(root, 'memory.json'))
  const trivial = await store.remember({ content: '今天喝了普通白水', tags: ['饮水'], importance: 10 })
  const important = await store.remember({ content: '第一次共同阅读医学文献', tags: ['阅读'], importance: 90 })
  assert.ok(new Date(trivial.expiresAt) < new Date(important.expiresAt))
  const reinforced = await store.reinforce(important.id, 5)
  assert.equal(reinforced.importance, 95)
  const results = await store.search('共同阅读', { limit: 5 })
  assert.equal(results[0].id, important.id)
})

test('legacy memories without expiry do not gain a sliding expiry during reload', async () => {
  const root = await mkdtemp(join(tmpdir(), 'memory-importance-'))
  const file = join(root, 'memory.json')
  await import('node:fs/promises').then(fs => fs.writeFile(file, JSON.stringify({ records: [{ content: '旧的稳定偏好', confidence: 1 }] })))
  const store = new MemoryStore(file)
  assert.equal((await store.load()).records[0].expiresAt, null)
})

test('random daily event respects inactivity, cooldown and deterministic roll', () => {
  const base = { now: new Date('2026-07-27T15:00:00'), independence: 20, love: 80, userActive: false, recent: [], roll: 0.01 }
  const event = chooseRandomEvent(base)
  assert.ok(['reading', 'work', 'thinking', 'observation', 'discovery', 'memory'].includes(event.category))
  assert.equal(chooseRandomEvent({ ...base, userActive: true }), null)
  assert.equal(chooseRandomEvent({ ...base, recent: [{ category: event.category, at: base.now.toISOString() }] })?.category === event.category, false)
  assert.equal(chooseRandomEvent({ ...base, roll: 0.99 }), null)
})

test('milestones detect first, cumulative, relationship and hidden achievements without duplication', () => {
  const state = { unlocked: [] }
  assert.deepEqual(detectMilestones({ state, event: { type: 'chat.completed', timestamp: '2026-07-27T12:00:00Z' }, counters: { chat: 1 } }).map(x => x.id), ['first-chat'])
  assert.deepEqual(detectMilestones({ state: { unlocked: ['first-chat'] }, event: { type: 'chat.completed', timestamp: '2026-07-27T12:00:00Z' }, counters: { chat: 10 } }).map(x => x.id), ['chat-count-10'])
  assert.deepEqual(detectMilestones({ state, event: { type: 'relationship.stage', metadata: { to: 'partners' }, timestamp: '2026-07-27T12:00:00Z' }, counters: {} }).map(x => x.id), ['relationship-partners'])
  assert.deepEqual(detectMilestones({ state, event: { type: 'chat.completed', metadata: { text: '晚安' }, timestamp: '2026-07-27T03:00:00+08:00' }, counters: {} }).map(x => x.id).sort(), ['first-chat', 'first-goodnight', 'late-night-companion'].sort())
})

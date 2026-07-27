import test from 'node:test'
import assert from 'node:assert/strict'
import { extractSharedEvent } from '../src/core/shared-event-extractor.js'

test('extractor keeps firsts, stages, gifts, dates, nicknames, promises, major tasks and anniversaries', () => {
  for (const type of ['shared.first', 'relationship.stage', 'gift.received', 'date.completed', 'shared.nickname', 'promise.kept', 'task.completed', 'shared.anniversary']) {
    const value = extractSharedEvent({ id: type, type, source: type === 'task.completed' ? 'tool' : 'user', scope: 'global', timestamp: '2026-07-26T12:00:00Z', metadata: type === 'task.completed' ? { significance: 'major', title: '重要任务' } : { title: type } })
    assert.ok(value, type)
    assert.equal(value.sourceEventId, type)
  }
})

test('ordinary chat and repeats are not permanently extracted', () => {
  assert.equal(extractSharedEvent({ id: 'c', type: 'chat.completed', source: 'user', scope: 'daily', timestamp: '2026-07-26T12:00:00Z' }), null)
  assert.equal(extractSharedEvent({ id: 'g', type: 'gift.received', source: 'user', scope: 'global', timestamp: '2026-07-26T12:00:00Z' }, { existingSourceEventIds: ['g'] }), null)
})

test('LLM candidates require allowlisted facts and reject sensitive payloads', () => {
  assert.equal(extractSharedEvent({ id: 'x', type: 'chat.completed', source: 'llm-candidate', scope: 'daily', timestamp: '2026-07-26T12:00:00Z', metadata: { candidateType: 'date', rawScreen: 'secret' } }), null)
  assert.ok(extractSharedEvent({ id: 'x2', type: 'date.completed', source: 'llm-candidate', scope: 'global', timestamp: '2026-07-26T12:00:00Z', metadata: { title: '夜谈' } }))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { companionEventKey, normalizeCompanionEvent } from '../src/core/companion-event.js'

test('companion events are allowlisted, immutable, timestamped and clone safe', () => {
  const input = {
    id: 'evt-001',
    type: 'care.received',
    timestamp: '2026-07-26T10:00:00.000Z',
    source: 'user',
    scope: 'global',
    metadata: { note: '记得休息', count: 2, nested: { ok: true } }
  }
  const original = structuredClone(input)
  const event = normalizeCompanionEvent(input)
  assert.deepEqual(input, original)
  assert.equal(event.id, 'evt-001')
  assert.equal(event.type, 'care.received')
  assert.equal(event.timestamp, '2026-07-26T10:00:00.000Z')
  assert.equal(companionEventKey(event), 'evt-001')
  assert.doesNotThrow(() => structuredClone(event))
})

test('companion events reject unknown types and filter sensitive payload fields', () => {
  assert.throws(() => normalizeCompanionEvent({ id: 'x', type: 'llm.set-love', source: 'llm-candidate' }), /type/i)
  const event = normalizeCompanionEvent({
    id: 'evt-002', type: 'gift.received', source: 'user', scope: 'daily',
    token: 'root-secret', screenImage: 'data:image/png;base64,secret',
    metadata: { meaning: '纪念', password: 'nope', audio: [1, 2], safe: true }
  })
  assert.equal('token' in event, false)
  assert.deepEqual(event.metadata, { meaning: '纪念', safe: true })
})

test('event keys are stable across repeated delivery and generated ids are deterministic from facts', () => {
  const fact = { type: 'task.completed', source: 'tool', scope: 'task', timestamp: '2026-07-26T11:00:00Z', metadata: { taskId: 'a' } }
  assert.equal(companionEventKey(normalizeCompanionEvent(fact)), companionEventKey(normalizeCompanionEvent(structuredClone(fact))))
})

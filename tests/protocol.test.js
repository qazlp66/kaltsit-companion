import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeHermesEvent, EventDeduper } from '../src/core/protocol.js'

test('Hermes event is normalized without message or tool payload', () => {
  const result = normalizeHermesEvent({
    type: 'response.completed', model: 'gpt-5.6', durationMs: 1200,
    message: 'private text', toolArgs: { path: 'secret' }
  })
  assert.deepEqual(result, { type: 'response.completed', model: 'gpt-5.6', durationMs: 1200 })
})

test('unknown event types are rejected', () => {
  assert.equal(normalizeHermesEvent({ type: 'raw.message', message: 'x' }), null)
})

test('duplicate event id is accepted only once inside its window', () => {
  const deduper = new EventDeduper(5000)
  assert.equal(deduper.accept('event-1', 1000), true)
  assert.equal(deduper.accept('event-1', 2000), false)
  assert.equal(deduper.accept('event-1', 7000), true)
})

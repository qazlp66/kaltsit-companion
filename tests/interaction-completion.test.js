import test from 'node:test'
import assert from 'node:assert/strict'
import { completionCompanionEvent } from '../src/core/interaction-completion.js'

test('completed chat and voice interactions emit bounded mode-aware facts without content', () => {
  assert.deepEqual(completionCompanionEvent({ mode: 'task', voice: true }), { type: 'voice.completed', source: 'system', scope: 'task', metadata: { mode: 'task' } })
  assert.deepEqual(completionCompanionEvent({ mode: 'rp', voice: false }), { type: 'chat.completed', source: 'system', scope: 'rp-private', metadata: { mode: 'rp' } })
})

test('completed Agent tool runs use the verified task event', () => {
  assert.deepEqual(completionCompanionEvent({ mode: 'task', tool: true }), { type: 'task.completed', source: 'tool', scope: 'task', metadata: { mode: 'task' } })
})

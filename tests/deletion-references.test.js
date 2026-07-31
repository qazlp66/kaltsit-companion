import test from 'node:test'
import assert from 'node:assert/strict'
import { deletionReferences } from '../src/core/deletion-references.js'

test('gift and completed date deletion identifies core and shared event references', () => {
  assert.deepEqual(deletionReferences('gifts', { id: 'gift-1', sourceEventId: 'evt-1', linkedEventId: 'shared-1' }), { coreEventIds: ['evt-1'], sharedEventIds: ['shared-1'] })
  assert.deepEqual(deletionReferences('dates', { id: 'date-1', sourceEventId: 'evt-2', linkedEventId: 'shared-2' }), { coreEventIds: ['evt-2'], sharedEventIds: ['shared-2'] })
})

test('timeline and event deletion resolves their underlying relationship memory', () => {
  assert.deepEqual(deletionReferences('timeline', { id: 'line-1', sourceEventId: 'evt-3', entityId: 'shared-3' }), { coreEventIds: ['evt-3'], sharedEventIds: ['shared-3'] })
  assert.deepEqual(deletionReferences('events', { id: 'shared-4', sourceEventId: 'evt-4' }), { coreEventIds: ['evt-4'], sharedEventIds: ['shared-4'] })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { CredentialPool, classifyCredentialFailure } from '../src/main/credential-pool.js'

test('credential pool selects by priority and rotates after authentication failure', () => {
  const pool = new CredentialPool([
    { secret: 'first', priority: 0 },
    { secret: 'second', priority: 1 }
  ], { now: () => 1_000 })

  const first = pool.acquire()
  assert.equal(first.secret, 'first')
  pool.recordFailure(first.id, { status: 401 })
  const second = pool.acquire()
  assert.equal(second.secret, 'second')
  assert.deepEqual(pool.snapshot(), { total: 2, ready: 1, cooldown: 0, invalid: 1, exhausted: 0 })
})

test('credential pool cools down transient failures without exposing secrets', () => {
  let now = 10_000
  const pool = new CredentialPool([{ secret: 'sk-super-secret', priority: 0 }], { now: () => now })
  const entry = pool.acquire()
  pool.recordFailure(entry.id, { status: 503 })
  assert.equal(pool.acquire(), null)
  assert.doesNotMatch(JSON.stringify(pool.snapshot()), /super-secret/)
  now += 31_000
  assert.equal(pool.acquire().secret, 'sk-super-secret')
})

test('credential failures distinguish auth, quota and transient errors', () => {
  assert.equal(classifyCredentialFailure({ status: 403 }).kind, 'invalid')
  assert.equal(classifyCredentialFailure({ status: 429, message: 'insufficient_quota' }).kind, 'exhausted')
  assert.equal(classifyCredentialFailure({ status: 429, message: 'rate limit' }).kind, 'cooldown')
  assert.equal(classifyCredentialFailure({ status: 502 }).kind, 'cooldown')
})

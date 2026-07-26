import test from 'node:test'
import assert from 'node:assert/strict'
import { CredentialPool } from '../src/main/credential-pool.js'
import { RealtimeSessionBroker } from '../src/main/realtime-session-broker.js'

test('Realtime broker rotates failed keys and returns only ephemeral session material', async () => {
  const pool = new CredentialPool([
    { secret: 'long-key-one', priority: 0 },
    { secret: 'long-key-two', priority: 1 }
  ])
  const authorizations = []
  const fetchImpl = async (_url, init) => {
    authorizations.push(init.headers.Authorization)
    if (authorizations.length === 1) {
      return new Response(JSON.stringify({ error: { message: 'invalid api key' } }), { status: 401 })
    }
    return new Response(JSON.stringify({ value: 'ek-short-lived', expires_at: 123456 }), { status: 200 })
  }
  const broker = new RealtimeSessionBroker({ pool, fetchImpl, model: 'gpt-realtime-2.1-mini' })
  const session = await broker.createSession({ instructions: 'brief' })

  assert.deepEqual(authorizations, ['Bearer long-key-one', 'Bearer long-key-two'])
  assert.equal(session.clientSecret, 'ek-short-lived')
  assert.equal(session.model, 'gpt-realtime-2.1-mini')
  assert.equal(session.output, 'text')
  assert.doesNotMatch(JSON.stringify(session), /long-key/)
  assert.deepEqual(broker.status().pool, { total: 2, ready: 1, cooldown: 0, invalid: 1, exhausted: 0 })
})

test('Realtime broker reports an unavailable pool without attempting a request', async () => {
  const broker = new RealtimeSessionBroker({ pool: new CredentialPool([]), fetchImpl: async () => { throw new Error('should not run') } })
  await assert.rejects(() => broker.createSession(), /没有可用的 OpenAI Realtime 凭证/)
  assert.equal(broker.status().configured, false)
})

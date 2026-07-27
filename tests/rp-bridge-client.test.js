import test from 'node:test'
import assert from 'node:assert/strict'
import { RPBridgeClient } from '../src/main/rp-bridge-client.js'

test('RP bridge rejects chat without adult confirmation', async () => {
  const bridge = new RPBridgeClient({ endpoint: 'https://rp.example.com', adultConfirmed: false })
  await assert.rejects(() => bridge.chat({ messages: [{ role: 'user', content: 'hi' }] }), /成年确认/)
})

test('RP bridge sends adult_confirmed flag and returns reply', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return new Response(JSON.stringify({
      ok: true,
      reply: '博士，_rp_test_',
      vibe_action: null,
      state: { mode: 'off' }
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const bridge = new RPBridgeClient({ endpoint: 'https://rp.example.com', adultConfirmed: true, fetchImpl })
  const result = await bridge.chat({ messages: [{ role: 'user', content: '测试' }] })
  assert.equal(result.reply, '博士，_rp_test_')
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.adult_confirmed, true)
})

test('RP bridge health check returns false for unreachable endpoint', async () => {
  const bridge = new RPBridgeClient({ endpoint: 'https://invalid.example.com', fetchImpl: async () => { throw new Error('timeout') } })
  assert.equal(await bridge.health(), false)
})

test('RP bridge sanitizes trailing slash from endpoint', () => {
  const bridge = new RPBridgeClient({ endpoint: 'https://rp.example.com/' })
  assert.equal(bridge.endpoint, 'https://rp.example.com')
})

test('RP bridge writes only canonical multi-worldbook settings', async () => {
  let requestBody
  const bridge = new RPBridgeClient({
    endpoint: 'https://rp.example.com',
    adultConfirmed: true,
    fetchImpl: async (_url, init) => {
      requestBody = JSON.parse(init.body)
      return new Response(JSON.stringify({ ok: true, reply: '收到' }), { status: 200 })
    }
  })
  await bridge.chat({
    messages: [{ role: 'user', content: '继续' }],
    rpSettings: { worldbook_preset: '旧世界书', worldbook_presets: ['新世界书', '新世界书'] }
  })
  assert.deepEqual(requestBody.rp_settings.worldbook_presets, ['新世界书'])
  assert.equal('worldbook_preset' in requestBody.rp_settings, false)
})

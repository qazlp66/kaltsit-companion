import test from 'node:test'
import assert from 'node:assert/strict'
import { loadOptionalHermesEnv } from '../src/main/hermes-env-loader.js'

test('optional Hermes environment falls back when its secret file is unavailable', async () => {
  const result = await loadOptionalHermesEnv('restricted.env', async () => {
    const error = new Error('permission denied')
    error.code = 'EPERM'
    throw error
  })
  assert.deepEqual(result, {})
})

test('optional Hermes environment parses readable values', async () => {
  assert.deepEqual(await loadOptionalHermesEnv('ok.env', async () => 'A=one\nB=two\n'), { A: 'one', B: 'two' })
})

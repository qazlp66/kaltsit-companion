import test from 'node:test'
import assert from 'node:assert/strict'
import { MemoryHubClient, formatMemoryContext, mergeVisibleMemories, parseMemoryDirective } from '../src/main/memory-hub-client.js'

test('explicit memory directives map to the intended scope', () => {
  assert.deepEqual(parseMemoryDirective('两个端都记住：我喜欢简洁回复', 'desktop-rp'), { scope: 'shared', content: '我喜欢简洁回复' })
  assert.deepEqual(parseMemoryDirective('只让桌宠记住：医疗室剧情停在第二幕', 'desktop-rp'), { scope: 'desktop-rp', content: '医疗室剧情停在第二幕' })
  assert.deepEqual(parseMemoryDirective('记住：项目使用 Node 22', 'desktop-task'), { scope: 'desktop-task', content: '项目使用 Node 22' })
  assert.equal(parseMemoryDirective('今天天气怎么样', 'desktop-task'), null)
})

test('memory context preserves visible scope labels', () => {
  const text = formatMemoryContext([
    { scope: 'shared', content: '用户喜欢简洁回答' },
    { scope: 'desktop-task', content: '项目使用 Node.js' },
  ])
  assert.match(text, /共享核心记忆/)
  assert.match(text, /桌宠任务私有记忆/)
})

test('shared core is always merged while unrelated private memories stay query-bound', () => {
  const merged = mergeVisibleMemories(
    [{ id: 'p1', scope: 'desktop-task', content: '相关任务事实' }],
    [
      { id: 's1', scope: 'shared', content: '稳定共享偏好' },
      { id: 'p2', scope: 'desktop-task', content: '无关私有事实' },
    ],
  )
  assert.deepEqual(merged.map(item => item.id), ['s1', 'p1'])
})

test('client sends authenticated search without exposing token in result', async () => {
  const calls = []
  const client = new MemoryHubClient({
    endpoint: 'http://memory.test', token: 'secret-token',
    fetchImpl: async (url, init) => {
      calls.push({ url, init })
      return { ok: true, json: async () => ({ ok: true, memories: [{ scope: 'shared', content: '偏好' }] }) }
    }
  })
  const result = await client.search({ reader: 'desktop-task', query: '偏好' })
  assert.equal(result[0].content, '偏好')
  assert.equal(calls[0].url, 'http://memory.test/v1/memory/search')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer secret-token')
  assert.equal(JSON.stringify(result).includes('secret-token'), false)
})

test('unconfigured client is unavailable and returns no memories', async () => {
  const client = new MemoryHubClient()
  assert.equal(client.configured, false)
  assert.deepEqual(await client.search({ reader: 'desktop-task', query: 'x' }), [])
})

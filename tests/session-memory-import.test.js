import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeImportedMemory, selectImportableMessages } from '../src/main/session-memory-import.js'

test('normalizes assistant session summaries without preserving operational noise', () => {
  const result = normalizeImportedMemory({
    role: 'assistant',
    content: '用户喜欢紫色玻璃拟态界面。\n[tool: terminal]\n已部署成功。',
    timestamp: 1780000000
  }, { sessionId: 'session-a' })
  assert.deepEqual(result, {
    content: '用户喜欢紫色玻璃拟态界面。',
    category: 'session-summary',
    source: 'hermes-session:session-a',
    sensitivity: 'private',
    confidence: 0.75
  })
})

test('imports only durable declarative facts from a Hermes session', () => {
  const messages = [
    { role: 'user', content: '继续' },
    { role: 'assistant', content: '用户偏好简洁回复。\n项目采用共享记忆中心，task/RP 私有记忆隔离。' },
    { role: 'assistant', content: '下一步运行 npm test。' },
    { role: 'tool', content: 'secret token' }
  ]
  const selected = selectImportableMessages(messages, { sessionId: 'session-a' })
  assert.deepEqual(selected.map(item => item.content), [
    '用户偏好简洁回复。',
    '项目采用共享记忆中心，task/RP 私有记忆隔离。'
  ])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { ConversationContext } from '../src/main/conversation-context.js'

test('recent conversation keeps complete turns and trims the oldest turn', () => {
  const context = new ConversationContext({ maxTurns: 2 })
  context.record('task', '第一句', '第一答')
  context.record('task', '第二句', '第二答')
  context.record('task', '第三句', '第三答')
  assert.deepEqual(context.messages('task'), [
    { role: 'user', content: '第二句' },
    { role: 'assistant', content: '第二答' },
    { role: 'user', content: '第三句' },
    { role: 'assistant', content: '第三答' }
  ])
})

test('task and RP conversation contexts remain isolated', () => {
  const context = new ConversationContext()
  context.record('task', '任务问题', '任务回答')
  context.record('rp', '私人问题', '私人回答')
  assert.match(JSON.stringify(context.messages('task')), /任务问题/)
  assert.doesNotMatch(JSON.stringify(context.messages('task')), /私人问题/)
  assert.match(JSON.stringify(context.messages('rp')), /私人问题/)
})

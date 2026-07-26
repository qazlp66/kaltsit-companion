import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { routeVoiceReply, resolveVoiceRoute } from '../src/main/voice-agent-router.js'

const mainSource = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')

test('voice route prefers the local low-latency model', async () => {
  const calls = []
  const localClient = {
    chat: async (messages, options) => {
      calls.push({ provider: 'local', messages, options })
      return '本地回复。'
    }
  }
  const hermesClient = { chat: async () => { throw new Error('Hermes should not run') } }
  const result = await routeVoiceReply({
    messages: [{ role: 'user', content: '陪我说句话' }],
    localClient,
    hermesClient,
    signal: AbortSignal.timeout(1000)
  })
  assert.deepEqual(result, { reply: '本地回复。', provider: 'ollama' })
  assert.equal(calls.length, 1)
})

test('voice route falls back to Hermes when Ollama is unavailable', async () => {
  const localClient = { chat: async () => { throw new Error('offline') } }
  let hermesCalls = 0
  const hermesClient = {
    chat: async (_messages, { signal }) => {
      hermesCalls += 1
      assert.ok(signal)
      return '远程回退。'
    }
  }
  const result = await routeVoiceReply({
    messages: [{ role: 'user', content: '你好' }],
    localClient,
    hermesClient,
    signal: AbortSignal.timeout(1000)
  })
  assert.deepEqual(result, { reply: '远程回退。', provider: 'hermes', fallbackReason: 'offline' })
  assert.equal(hermesCalls, 1)
})

test('voice route sends actionable or complex requests directly to Hermes', async () => {
  let localCalls = 0
  const localClient = { chat: async () => { localCalls += 1; return 'wrong' } }
  const hermesClient = { chat: async () => '已检查项目测试。' }
  const result = await routeVoiceReply({
    messages: [{ role: 'user', content: '帮我运行项目测试并修复报错' }],
    query: '帮我运行项目测试并修复报错',
    localClient,
    hermesClient
  })
  assert.deepEqual(result, { reply: '已检查项目测试。', provider: 'hermes' })
  assert.equal(localCalls, 0)
})

test('voice routing modes enforce Agent, local chat, and RP isolation', () => {
  assert.equal(resolveVoiceRoute({ query: '你好', mode: 'task', voiceRoute: 'always-agent' }), 'hermes')
  assert.equal(resolveVoiceRoute({ query: '检查磁盘空间', mode: 'task', voiceRoute: 'auto' }), 'hermes')
  assert.equal(resolveVoiceRoute({ query: '你好', mode: 'task', voiceRoute: 'auto' }), 'local')
  assert.equal(resolveVoiceRoute({ query: '检查磁盘空间', mode: 'task', voiceRoute: 'chat-only' }), 'local')
  assert.equal(resolveVoiceRoute({ query: '检查磁盘空间', mode: 'rp', voiceRoute: 'always-agent' }), 'rp')
})

test('actionable voice categories bypass local chat', () => {
  for (const text of [
    '读取桌面上的文件', '执行一段代码', '检查当前端口', '搜索今天的新闻',
    '查看天气', '给当前屏幕截图', '明天提醒我吃药', '安装这个软件',
    '部署到服务器', '给朋友发送消息', '下载这个页面', '检查远程服务状态'
  ]) assert.equal(resolveVoiceRoute({ query: text, mode: 'task', voiceRoute: 'auto' }), 'hermes', text)
})

test('voice route does not hide user cancellation behind fallback', async () => {
  const abort = new DOMException('cancelled', 'AbortError')
  const localClient = { chat: async () => { throw abort } }
  const hermesClient = { chat: async () => { throw new Error('must not fallback') } }
  await assert.rejects(
    () => routeVoiceReply({
      messages: [{ role: 'user', content: '你好' }],
      query: '你好',
      localClient,
      hermesClient,
      signal: AbortSignal.abort()
    }),
    error => error?.name === 'AbortError'
  )
})

test('main process wires voice-only task turns through Ollama with Hermes fallback and cancellation', () => {
  assert.match(mainSource, /import \{ OllamaVoiceClient \} from ['"]\.\/ollama-voice-client\.js['"]/)
  assert.match(mainSource, /localVoiceClient = new OllamaVoiceClient/)
  assert.match(mainSource, /routeVoiceReply\(\{[\s\S]*localClient: localVoiceClient[\s\S]*hermesClient: agentClient[\s\S]*signal: agentAbort\.signal/)
  assert.match(mainSource, /agentClient\.chat\(messages, \{ signal: agentAbort\.signal \}\)/)
})

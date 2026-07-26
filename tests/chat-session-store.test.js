import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ChatSessionStore } from '../src/main/chat-session-store.js'

test('chat session store supports lifecycle, search, favorite and archive', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-sessions-'))
  const store = new ChatSessionStore(join(dir, 'sessions.json'))
  const created = await store.create({ title: '磁盘检查', mode: 'task' })
  await store.append(created.id, { role: 'user', text: '检查磁盘' })
  await store.rename(created.id, '系统检查')
  await store.update(created.id, { favorite: true, archived: true })
  const found = await store.search('系统')
  assert.equal(found.length, 1)
  assert.equal(found[0].favorite, true)
  assert.equal(found[0].archived, true)
  assert.equal(found[0].messages[0].text, '检查磁盘')
  await store.remove(created.id)
  assert.deepEqual(await store.list(), [])
})

test('chat sessions never persist pending/raw media/secrets and remain bounded', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-sessions-'))
  const store = new ChatSessionStore(join(dir, 'sessions.json'), { maxMessages: 3 })
  const session = await store.create({ title: 'safe' })
  await store.append(session.id, { role: 'assistant', text: 'pending', pending: true })
  await store.append(session.id, { role: 'user', text: 'one', audio: [1], apiKey: 'secret' })
  await store.append(session.id, { role: 'assistant', text: 'two', screenshot: 'raw' })
  await store.append(session.id, { role: 'user', text: 'three' })
  await store.append(session.id, { role: 'assistant', text: 'four' })
  const restored = (await store.list())[0]
  assert.deepEqual(restored.messages.map(x => x.text), ['two', 'three', 'four'])
  assert.equal(JSON.stringify(restored).includes('secret'), false)
  assert.equal(JSON.stringify(restored).includes('raw'), false)
})

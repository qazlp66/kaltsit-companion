import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { MemoryStore } from '../src/main/memory-store.js'

async function store() {
  const dir = await mkdtemp(join(tmpdir(), 'kaltsit-memory-'))
  return new MemoryStore(join(dir, 'memory.json'), { maxRecords: 5 })
}

test('memory upsert deduplicates normalized content and merges metadata', async () => {
  const memory = await store()
  const first = await memory.remember({ content: '博士喜欢 红茶', tags: ['preference'], confidence: 0.8 })
  const second = await memory.remember({ content: '  博士喜欢   红茶  ', tags: ['drink'], confidence: 0.95 })
  assert.equal(first.id, second.id)
  const snapshot = await memory.load()
  assert.equal(snapshot.records.length, 1)
  assert.deepEqual(snapshot.records[0].tags.sort(), ['drink', 'preference'])
  assert.equal(snapshot.records[0].confidence, 0.95)
})

test('memory search ranks content and tag matches without returning expired records', async () => {
  const memory = await store()
  await memory.remember({ content: '用户下午容易疲劳', tags: ['health', 'routine'] })
  await memory.remember({ content: '用户喜欢凯尔希', tags: ['character'] })
  await memory.remember({ content: '临时提醒', tags: ['routine'], expiresAt: '2000-01-01T00:00:00.000Z' })
  const results = await memory.search('下午 疲劳 routine', { now: '2026-07-23T12:00:00.000Z' })
  assert.equal(results[0].content, '用户下午容易疲劳')
  assert.equal(results.some(item => item.content === '临时提醒'), false)
})

test('memory store recovers from malformed JSON and writes atomically', async () => {
  const memory = await store()
  await writeFile(memory.filePath, '{broken', 'utf8')
  assert.deepEqual((await memory.load()).records, [])
  await memory.remember({ content: '恢复后的记忆' })
  const raw = JSON.parse(await readFile(memory.filePath, 'utf8'))
  assert.equal(raw.records[0].content, '恢复后的记忆')
})

test('Chinese queries match memories by meaningful overlapping n-grams', async () => {
  const memory = await store()
  await memory.remember({ content: '桌宠测试验证码是青苔37', confidence: 1 })
  const results = await memory.search('我的桌宠测试验证码是什么？只回复验证码。')
  assert.equal(results[0]?.content, '桌宠测试验证码是青苔37')
})

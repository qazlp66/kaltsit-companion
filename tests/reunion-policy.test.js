import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseReunion } from '../src/core/reunion-policy.js'
import { readFile } from 'node:fs/promises'

test('reunion intensity follows offline duration without blame', () => {
  const short = chooseReunion({ offlineSince: '2026-07-26T10:00:00Z', now: '2026-07-26T11:00:00Z', cycleId: 'a' })
  const long = chooseReunion({ offlineSince: '2026-07-24T10:00:00Z', now: '2026-07-26T11:00:00Z', cycleId: 'b' })
  assert.equal(short.level, 'brief')
  assert.equal(long.level, 'long')
  assert.doesNotMatch(`${short.opening}${long.opening}`, /抛弃|失约|惩罚|扣/)
})

test('reunion resumes newest open topic or shared plan before simulated life', () => {
  const topic = chooseReunion({ offlineSince: '2026-07-25T10:00:00Z', now: '2026-07-26T11:00:00Z', cycleId: 'a', openTopics: [{ title: '旧话题', updatedAt: 1 }, { title: '新话题', updatedAt: 2 }], lifeFragments: [{ summary: '阅读了一会儿' }] })
  assert.equal(topic.topic, '新话题')
  const plan = chooseReunion({ offlineSince: '2026-07-25T10:00:00Z', now: '2026-07-26T11:00:00Z', cycleId: 'b', sharedPlans: [{ title: '一起听歌', updatedAt: 3 }] })
  assert.equal(plan.topic, '一起听歌')
})

test('same persisted offline cycle only triggers once', () => {
  const value = chooseReunion({ offlineSince: '2026-07-25T10:00:00Z', now: '2026-07-26T11:00:00Z', cycleId: 'cycle-1', handledCycleIds: ['cycle-1'] })
  assert.equal(value, null)
})

test('main persists a heartbeat fallback for abrupt closing and reuses one shared-life snapshot', async () => {
  const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  assert.match(main, /lastSeenAt = now\.getTime\(\)/)
  assert.match(main, /Math\.max\(Number\(state\.proactive\.lastClosedAt/)
  assert.match(main, /const sharedLife = await sharedLifeStore\.snapshot\(\)/)
})

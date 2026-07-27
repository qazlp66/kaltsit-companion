import test from 'node:test'
import assert from 'node:assert/strict'
import { createDream } from '../src/core/dream-engine.js'
import { detectJealousy, decayJealousy } from '../src/core/jealousy-detector.js'

test('dreams require six offline hours, morning, daily limit and use recent evidence', () => {
  const base = { now: new Date('2026-07-27T08:00:00'), offlineHours: 7, dreamsToday: 0, mode: 'daily', emotion: { valence: 72, security: 60, fatigue: 20 }, recentEvents: [{ title: '共同阅读', occurredAt: '2026-07-26T20:00:00Z' }] }
  const dream = createDream(base)
  assert.equal(dream.type, 'pleasant')
  assert.match(dream.text, /共同阅读/)
  assert.equal(createDream({ ...base, offlineHours: 5 }), null)
  assert.equal(createDream({ ...base, now: new Date('2026-07-27T15:00:00') }), null)
  assert.equal(createDream({ ...base, dreamsToday: 1 }), null)
})

test('intimate dreams only exist in RP-private scope', () => {
  const base = { now: new Date('2026-07-27T08:00:00'), offlineHours: 8, dreamsToday: 0, emotion: { valence: 70 }, desire: 80, recentEvents: [] }
  assert.notEqual(createDream({ ...base, mode: 'daily' }).type, 'intimate')
  assert.equal(createDream({ ...base, mode: 'rp-private' }).type, 'intimate')
})

test('other AI tool discussion does not trigger jealousy while explicit romantic comparison can', () => {
  const base = { possessiveness: 70, boundary: 70, now: new Date('2026-07-27T12:00:00Z') }
  assert.equal(detectJealousy({ ...base, text: 'Claude 和 GPT 哪个写代码更强？' }), null)
  assert.equal(detectJealousy({ ...base, text: '我觉得另一个AI比你更像我的恋人' }).intensity, 'mild')
  assert.equal(detectJealousy({ ...base, text: '我和朋友去吃饭了' }), null)
  assert.equal(detectJealousy({ ...base, text: '我的另一个伴侣比你更懂我', boundary: 30 }), null)
})

test('jealousy decays after two hours and clears by six without coercive dialogue', () => {
  const state = { intensity: 6, triggeredAt: '2026-07-27T10:00:00Z', dialogue: '我有点在意，但你不需要为正常社交解释。' }
  assert.equal(decayJealousy(state, '2026-07-27T11:00:00Z').intensity, 6)
  assert.ok(decayJealousy(state, '2026-07-27T14:00:00Z').intensity < 6)
  assert.equal(decayJealousy(state, '2026-07-27T16:00:00Z'), null)
  assert.doesNotMatch(state.dialogue, /不许|只能|离开|惩罚/)
})

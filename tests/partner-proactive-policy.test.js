import test from 'node:test'
import assert from 'node:assert/strict'
import { choosePartnerProactiveAction } from '../src/core/partner-proactive-policy.js'

const base = { now: '2026-07-26T08:00:00Z', lastUserActivityAt: '2026-07-26T06:00:00Z', initiative: 70, dailyCount: 0, dailyLimit: 6, cooldownMinutes: 30 }

test('partner policy covers greetings, daily sharing, reunion, affection and shared invitations', () => {
  assert.equal(choosePartnerProactiveAction(base).reason, 'morning')
  assert.equal(choosePartnerProactiveAction({ ...base, now: '2026-07-26T21:00:00Z' }).reason, 'evening')
  assert.ok(['share', 'missing', 'welcome-back', 'shared-invitation'].includes(choosePartnerProactiveAction({ ...base, now: '2026-07-26T15:00:00Z', absentHours: 10, sharedPlan: { title: '阅读' } }).reason))
})

test('intimacy actions observe content controls and refusal cooldown without relationship penalties', () => {
  const intimate = choosePartnerProactiveAction({ ...base, now: '2026-07-26T18:00:00Z', closeness: 90, physicalIntimacyExpression: 90, relationshipStage: 'partners' })
  assert.ok(['kiss', 'hug', 'cuddle', 'date-invite'].includes(intimate.action))
  const refused = choosePartnerProactiveAction({ ...base, lastIntimacyRefusedAt: '2026-07-26T07:30:00Z', closeness: 100, physicalIntimacyExpression: 100, relationshipStage: 'deep-bond' })
  assert.notEqual(refused?.category, 'intimacy')
  assert.equal(refused?.companionEvent, undefined)
})

test('care policy supports uncertain check-in, quiet company, practical help and at most one follow-up', () => {
  const care = choosePartnerProactiveAction({ ...base, possibleFatigue: true, emotionalCareExpression: 80 })
  assert.equal(care.category, 'care')
  assert.match(care.opening, /可能|如果/)
  const quiet = choosePartnerProactiveAction({ ...base, possibleLowMood: true, carePreference: 'quiet' })
  assert.equal(quiet.action, 'quiet-company')
  const done = choosePartnerProactiveAction({ ...base, possibleLowMood: true, followUpCount: 1 })
  assert.equal(done, null)
})

test('same opening, action and topic are not repeated and initiative controls cadence, not possessiveness', () => {
  const recent = [{ opening: '早。先喝点水。', action: 'greet', topic: '今天的安排' }]
  const selected = choosePartnerProactiveAction({ ...base, recent })
  assert.notEqual(selected.opening, recent[0].opening)
  assert.equal(choosePartnerProactiveAction({ ...base, initiative: 0 }), null)
  const low = choosePartnerProactiveAction({ ...base, possessivenessExpression: 0 })
  const high = choosePartnerProactiveAction({ ...base, possessivenessExpression: 100 })
  assert.equal(Boolean(low), Boolean(high))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { applyJournalFeedback, chooseJournalTrigger } from '../src/core/journal-engine.js'
import { composeJournalPrompt } from '../src/core/journal-prompt.js'

const now = new Date('2026-07-27T22:30:00+08:00')
const base = {
  now,
  companionState: {
    relationship: { stage: 'partners' },
    emotion: { valence: 55, arousal: 35, security: 60, fatigue: 25 },
    expression: { independence: 50 }
  },
  recentEvents: [],
  existingEntries: []
}

test('journal engine prioritizes one unused milestone source', () => {
  const trigger = chooseJournalTrigger({
    ...base,
    recentEvents: [{ id: 'milestone-1', type: 'relationship.stage.changed', title: '成为恋人', timestamp: now.toISOString() }]
  })
  assert.equal(trigger.type, 'milestone-mark')
  assert.deepEqual(trigger.sourceRefs, ['milestone-1'])
  assert.equal(chooseJournalTrigger({ ...base, recentEvents: [{ id: 'milestone-1', type: 'relationship.stage.changed', timestamp: now.toISOString() }], existingEntries: [{ type: 'milestone-mark', sourceRefs: ['milestone-1'], createdAt: now.toISOString() }] }), null)
})

test('journal engine selects emotional processing only after four sustained hours and respects weekly cap', () => {
  const emotional = { ...base.companionState, emotion: { ...base.companionState.emotion, valence: 32, extremeSince: new Date(now.getTime() - 4 * 3_600_000).toISOString() } }
  assert.equal(chooseJournalTrigger({ ...base, companionState: emotional })?.type, 'emotional-processing')
  const entries = [1, 2].map(index => ({ id: String(index), type: 'emotional-processing', createdAt: new Date(now.getTime() - index * 86_400_000).toISOString() }))
  assert.equal(chooseJournalTrigger({ ...base, companionState: emotional, existingEntries: entries }), null)
})

test('journal engine delays reflections and limits night reviews to interactive nights', () => {
  const event = { id: 'date-1', type: 'date.completed', title: '共同阅读', timestamp: new Date(now.getTime() - 3 * 3_600_000).toISOString() }
  assert.equal(chooseJournalTrigger({ ...base, recentEvents: [event] })?.type, 'reflection')
  assert.equal(chooseJournalTrigger({ ...base, recentEvents: [{ ...event, timestamp: new Date(now.getTime() - 60 * 60_000).toISOString() }] })?.type, undefined)
  assert.equal(chooseJournalTrigger({ ...base, interactionToday: true })?.type, 'night-review')
  assert.equal(chooseJournalTrigger({ ...base, interactionToday: false }), null)
})

test('journal prompt is type-specific, character-specific and bounded', () => {
  const prompt = composeJournalPrompt({
    trigger: { type: 'night-review', promptContext: '今天一起整理了工作。', sourceRefs: [] },
    companionState: base.companionState,
    now,
    recentTitles: ['昨天的记录', '一次共同阅读']
  })
  assert.match(prompt, /你是凯尔希/)
  assert.match(prompt, /夜间回顾/)
  assert.match(prompt, /恋人/)
  assert.match(prompt, /不使用 emoji/)
  assert.ok(prompt.length <= 1200)
})

test('journal feedback uses the approved tiny emotion deltas', () => {
  assert.deepEqual(applyJournalFeedback({ valence: 50, arousal: 50, security: 50, fatigue: 50 }, 'emotional-processing'), { valence: 50, arousal: 47, security: 53, fatigue: 52 })
  assert.deepEqual(applyJournalFeedback({ valence: 50, arousal: 50, security: 50, fatigue: 50 }, 'fragment'), { valence: 50, arousal: 50, security: 50, fatigue: 50 })
})

test('main heartbeat evaluates autonomous journal triggers and applies feedback', async () => {
  const main = await import('node:fs/promises').then(fs => fs.readFile(new URL('../src/main/index.js', import.meta.url), 'utf8'))
  assert.match(main, /async function maybeWriteJournal/)
  assert.match(main, /chooseJournalTrigger\(/)
  assert.match(main, /applyJournalFeedback\(/)
  assert.match(main, /await maybeWriteJournal\(now\)/)
})

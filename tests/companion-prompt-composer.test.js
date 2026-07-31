import test from 'node:test'
import assert from 'node:assert/strict'
import { composeCompanionPrompt } from '../src/main/companion-prompt-composer.js'

const core = {
  relationship: { affection: 72, love: 63, dependency: 51, desire: 94, possessiveness: 88, security: 70, boundary: 75, keyEventCount: 3 },
  emotion: { valence: 66, arousal: 42, security: 73, fatigue: 61 },
  expression: { closeness: 70, initiative: 60, physicalIntimacyExpression: 95, possessivenessExpression: 90, crossMode: 'isolated' },
  life: { activity: 'reading', energy: 39 }
}

test('task prompt uses natural summaries and excludes adult values, RP text and adult events', () => {
  const prompt = composeCompanionPrompt({
    basePrompt: '你是凯尔希。', mode: 'task', coreState: core,
    sharedLife: { openTopics: [{ title: '明天的结果', scope: 'daily' }], events: [{ title: '成人回忆', scope: 'rp-private' }] },
    rpPrivateText: '只在RP出现的私密设定'
  })
  assert.match(prompt, /关系阶段|当前状态|阅读/)
  assert.doesNotMatch(prompt, /94|88|desire|possessiveness|成人回忆|私密设定/)
  assert.ok(prompt.length < 4000)
})

test('daily and RP prompts share continuity but RP alone can receive private context', () => {
  const daily = composeCompanionPrompt({ basePrompt: 'base', mode: 'daily', coreState: core, rpPrivateText: 'RP-ONLY' })
  const rp = composeCompanionPrompt({ basePrompt: 'base', mode: 'rp', coreState: core, rpPrivateText: 'RP-ONLY' })
  assert.doesNotMatch(daily, /RP-ONLY/)
  assert.match(rp, /RP-ONLY/)
  assert.match(daily, /表达策略/)
  assert.match(rp, /表达策略/)
})

test('prompt bounds unfinished topics and does not expose exact relationship numbers', () => {
  const prompt = composeCompanionPrompt({ basePrompt: 'x'.repeat(10000), mode: 'daily', coreState: core, sharedLife: { openTopics: Array.from({ length: 50 }, (_, i) => ({ title: `topic-${i}-${'y'.repeat(200)}` })) } })
  assert.ok(prompt.length <= 4000)
  assert.doesNotMatch(prompt, /好感\s*72|爱意\s*63/)
  assert.match(prompt, /topic-0/)
  assert.doesNotMatch(prompt, /topic-49/)
})

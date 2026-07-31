import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { composeCompanionPrompt } from '../src/main/companion-prompt-composer.js'
import { PET_MOTIONS, reducePetMotion } from '../src/core/pet-motion-state.js'

test('companion prompt receives time, season, idle, dream and restrained jealousy context', () => {
  const prompt = composeCompanionPrompt({
    basePrompt: '基础', mode: 'daily',
    coreState: { relationship: { stage: 'partners' }, emotion: { valence: 60, arousal: 40, security: 70, fatigue: 20 }, expression: {}, life: {} },
    timeContext: { timeOfDay: 'night', ambientMood: '安静亲近', greetingStyle: '更柔和的对话' },
    seasonalContext: { season: 'summer', greetingStyle: '先补充水分', festival: null },
    idleBehavior: { id: 'reading' }, dream: { type: 'pleasant', text: '梦到了共同阅读。' }, jealousy: { intensity: 'mild', dialogue: '我有点在意，但不限制你。' }
  })
  assert.match(prompt, /当前时段：night/)
  assert.match(prompt, /当前季节：summer/)
  assert.match(prompt, /当前待机行为：reading/)
  assert.match(prompt, /梦境线索：梦到了共同阅读/)
  assert.match(prompt, /不限制用户现实社交/)
})

test('idle motions remain below interaction priorities and can be force-interrupted', () => {
  for (const motion of ['idle-dozing', 'idle-reading', 'idle-stretching', 'idle-head-tilt', 'idle-hair-touch', 'idle-humming', 'idle-daydreaming', 'idle-organize']) assert.ok(PET_MOTIONS.includes(motion))
  const idle = reducePetMotion({ current: 'idle', previous: null }, { type: 'idle.behavior', motion: 'idle-reading' })
  assert.equal(idle.current, 'idle-reading')
  assert.equal(reducePetMotion(idle, { type: 'voice.listening' }).current, 'listening')
})

test('main integrates context engine, random events, dreams, touch and milestones into real flows', async () => {
  const main = await readFile(new URL('../src/main/index.js', import.meta.url), 'utf8')
  for (const token of ['getTimeContext(', 'getSeasonalContext(', 'chooseIdleBehavior(', 'chooseRandomEvent(', 'createDream(', 'detectJealousy(', 'resolveTouchFeedback(', 'detectMilestones(']) assert.match(main, new RegExp(token.replace('(', '\\(')))
  assert.match(main, /companion:extensions:snapshot/)
  assert.match(main, /companion:touch:apply/)
  assert.match(main, /event\.sender !== mainWindow\.webContents/)
  assert.match(main, /applyBondAction\(await legacyBondStore\.load\(\), 'touch'/)
})

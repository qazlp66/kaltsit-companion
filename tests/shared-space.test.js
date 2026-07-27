import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { sharedSpaceView } from '../src/chat/shared-space.js'

test('shared space provides today, schedules, gift cabinet, dates, timeline, journal and together actions', () => {
  const view = sharedSpaceView({
    life: { activity: 'reading', roomLocation: 'desk', activityPose: 'seated', ambientState: 'quiet' },
    schedules: [{ title: '共同阅读' }], gifts: [{ name: '书签', meaning: '一起阅读', linkedEventTitle: '第一次夜谈' }],
    dates: [{ id: 'd1', title: '夜谈', status: 'paused' }], timeline: [{ title: '确定关系' }], journal: [{ title: '今日记录' }]
  })
  assert.equal(view.today, '阅读')
  assert.equal(view.schedules[0], '共同阅读')
  assert.deepEqual(view.gifts[0], { name: '书签', meaning: '一起阅读', linkedEvent: '第一次夜谈' })
  assert.equal(view.dates[0].canResume, true)
  assert.deepEqual(Object.keys(view.sections), ['today', 'schedules', 'gifts', 'dates', 'timeline', 'journal', 'together'])
  assert.deepEqual(view.roomProjection, { roomLocation: 'desk', activityPose: 'seated', ambientState: 'quiet' })
})

test('shared space markup is Phase A card space with reserved room data and responsive breakpoints', async () => {
  const [html, css] = await Promise.all([readFile(new URL('../src/chat/index.html', import.meta.url), 'utf8'), readFile(new URL('../src/chat/workbench.css', import.meta.url), 'utf8')])
  assert.match(html, /id="shared-space-view"/)
  assert.match(html, /data-room-location/)
  assert.match(css, /720px/)
  assert.match(css, /980px/)
  assert.doesNotMatch(html, /canvas[^>]+room|room-engine/)
})

test('shared space manages companion worldbooks, presets and typed journal cards', async () => {
  const source = await readFile(new URL('../src/chat/shared-space.js', import.meta.url), 'utf8')
  assert.match(source, /伴侣设定与连续性/)
  assert.match(source, /导入 SillyTavern/)
  assert.match(source, /配置预设/)
  assert.match(source, /listWorldbooks\(\)/)
  assert.match(source, /importWorldbook/)
  assert.match(source, /activatePreset/)
  assert.match(source, /journal-type-/)
})

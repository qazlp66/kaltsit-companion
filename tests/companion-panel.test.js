import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { companionPanelView } from '../src/chat/companion-panel.js'

const state = { relationship: { stage: 'partners', trend: 'closer', affection: 70, love: 61, dependency: 50, desire: 44, possessiveness: 31 }, emotion: { tone: '温和愉悦', energy: 66 }, life: { activity: 'reading' }, importantMoments: [{ title: '第一次约会' }], openTopics: [{ title: '明天的结果' }], sources: [{ label: '共同阅读', at: '今天' }] }

test('companion default view shows stage, trend, emotion, energy, life, moments and open topics without exact values', () => {
  const view = companionPanelView(state, { detailed: false })
  assert.equal(view.stage, '恋人')
  assert.equal(view.trend, '正在靠近')
  assert.equal(view.emotion, '温和愉悦')
  assert.equal(view.energy, '精力尚可')
  assert.equal(view.life, '阅读')
  assert.equal(view.importantMoments[0], '第一次约会')
  assert.equal(view.openTopics[0], '明天的结果')
  assert.equal('metrics' in view, false)
  assert.doesNotMatch(JSON.stringify(view), /70|61|50|44|31/)
})

test('detailed view exposes five relationship values and explainable sources only when enabled', () => {
  const view = companionPanelView(state, { detailed: true })
  assert.deepEqual(Object.keys(view.metrics), ['affection', 'love', 'dependency', 'desire', 'possessiveness'])
  assert.equal(view.metrics.love, 61)
  assert.equal(view.sources[0].label, '共同阅读')
})

test('companion panel markup includes seven expression controls, cross-mode and fluctuation settings', async () => {
  const [html, js] = await Promise.all([readFile(new URL('../src/chat/index.html', import.meta.url), 'utf8'), readFile(new URL('../src/chat/companion-panel.js', import.meta.url), 'utf8')])
  assert.match(html, /id="companion-view"/)
  for (const field of ['independence', 'closeness', 'initiative', 'possessivenessExpression', 'dailyAttachmentExpression', 'physicalIntimacyExpression', 'emotionalCareExpression']) assert.match(js, new RegExp(field))
  assert.match(js, /crossMode/)
  assert.match(js, /fluctuationMode/)
})
